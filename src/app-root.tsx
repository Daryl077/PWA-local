import { useEffect, useMemo, useState } from 'react'

import App from './app'
import { createAppServices } from './app/services'
import type { AppServices } from './app/types'
import type { Result } from './contracts/common'
import type { UserInfo } from './contracts/entities'
import type { Storage } from './contracts/storage'
import {
  AuthServiceImpl,
  FirstRunGate,
  LockOverlay,
  LoginScreen,
  can as canForRole,
  createOwner,
  hasOwner,
  needsOwnerRecovery,
  recoverOwnerAccess,
} from './features/auth'

type Props = {
  storage: Storage
  auth: AuthServiceImpl
  schemaVersion?: number
  services?: AppServices
}

const AUTO_LOCK_SETTING_ID = 'auto-lock-minutes'
const DEFAULT_AUTO_LOCK_MINUTES = 5

/**
 * Flujo de entrada: primer uso, login, trabajo y bloqueo rápido. La sesión
 * vive en el servicio y se pierde al recargar, como corresponde a un
 * dispositivo compartido en el local.
 */
export function AppRoot({ storage, auth, schemaVersion, services }: Props) {
  const [user, setUser] = useState<UserInfo | null>(null)
  const [isLocked, setIsLocked] = useState(false)
  const [loginMessage, setLoginMessage] = useState<string | null>(null)
  const [autoLockMinutes, setAutoLockMinutes] = useState(DEFAULT_AUTO_LOCK_MINUTES)
  const [isAutoLockSettingLoaded, setIsAutoLockSettingLoaded] = useState(false)
  const resolvedServices = useMemo(
    () => services ?? createAppServices(storage, auth),
    [storage, auth, services],
  )

  useEffect(() => {
    let cancelled = false
    void storage.repositories.settings
      .get(AUTO_LOCK_SETTING_ID)
      .then((setting) => {
        const value = setting?.value
        if (!cancelled && Number.isSafeInteger(value) && typeof value === 'number' && value >= 0) {
          setAutoLockMinutes(value)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsAutoLockSettingLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [storage])

  useEffect(() => {
    if (!user || isLocked || !isAutoLockSettingLoaded || autoLockMinutes === 0) return

    let timeoutId: ReturnType<typeof setTimeout>
    const lockForInactivity = () => {
      auth.lock()
      setIsLocked(true)
    }
    const restartTimer = () => {
      clearTimeout(timeoutId)
      timeoutId = setTimeout(lockForInactivity, autoLockMinutes * 60_000)
    }

    window.addEventListener('pointerdown', restartTimer)
    window.addEventListener('pointermove', restartTimer)
    window.addEventListener('keydown', restartTimer)
    restartTimer()

    return () => {
      clearTimeout(timeoutId)
      window.removeEventListener('pointerdown', restartTimer)
      window.removeEventListener('pointermove', restartTimer)
      window.removeEventListener('keydown', restartTimer)
    }
  }, [auth, autoLockMinutes, isAutoLockSettingLoaded, isLocked, user])

  function handleLogout(message?: string) {
    auth.logout()
    setUser(null)
    setIsLocked(false)
    setLoginMessage(message ?? null)
  }

  async function handleUnlock(password: string): Promise<Result<UserInfo>> {
    const result = await auth.unlock(password)

    if (result.ok) {
      setUser(result.value)
      setIsLocked(false)
    } else if (
      result.error.code === 'NOT_AUTHENTICATED' ||
      result.error.code === 'ACCOUNT_UNAVAILABLE'
    ) {
      setUser(null)
      setIsLocked(false)
    }

    return result
  }

  async function handleLogin(name: string, password: string): Promise<Result<UserInfo>> {
    const result = await auth.login(name, password)
    if (result.ok) {
      setUser(result.value)
      setLoginMessage(null)
    }

    return result
  }

  return (
    <FirstRunGate
      hasOwner={() => hasOwner(storage.repositories.users)}
      createOwner={(input) => createOwner(storage, input)}
      needsOwnerRecovery={() => needsOwnerRecovery(storage.repositories.users)}
      recoverAccess={(input) => recoverOwnerAccess(storage, input)}
    >
      {user === null ? (
        <LoginScreen onLogin={handleLogin} notice={loginMessage} />
      ) : (
        <>
          <div hidden={isLocked} inert={isLocked}>
            <App
              user={user}
              can={(action) => (isLocked ? canForRole(user.role, action) : auth.can(action))}
              auth={auth}
              services={resolvedServices}
              schemaVersion={schemaVersion}
              onAutoLockMinutesChange={setAutoLockMinutes}
              onLock={() => {
                auth.lock()
                setIsLocked(true)
              }}
              onLogout={handleLogout}
            />
          </div>
          {isLocked ? (
            <LockOverlay userName={user.name} onUnlock={handleUnlock} onLogout={handleLogout} />
          ) : null}
        </>
      )}
    </FirstRunGate>
  )
}
