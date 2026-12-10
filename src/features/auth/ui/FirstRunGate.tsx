import { useEffect, useState, type ReactNode } from 'react'

import type { Result } from '../../../contracts/common'
import type { UserInfo } from '../../../contracts/entities'
import type { FirstRunInput, RecoveryInput } from '../domain/first-run'
import { FirstRunScreen } from './FirstRunScreen'
import { RecoverAccessScreen } from './RecoverAccessScreen'

type Props = {
  hasOwner: () => Promise<boolean>
  createOwner: (input: FirstRunInput) => Promise<Result<UserInfo>>
  needsOwnerRecovery?: () => Promise<boolean>
  recoverAccess?: (input: RecoveryInput) => Promise<Result<UserInfo>>
  children: ReactNode
}

type GateStatus = 'checking' | 'first-run' | 'recovery' | 'ready' | 'failed'

/**
 * Deja pasar a la app solo si ya existe el Dueño; si no, muestra el primer uso.
 * Las funciones se reciben desde afuera para poder probar la pantalla sin abrir la base de datos.
 */
export function FirstRunGate({
  hasOwner,
  createOwner,
  needsOwnerRecovery,
  recoverAccess,
  children,
}: Props) {
  const [status, setStatus] = useState<GateStatus>('checking')

  useEffect(() => {
    let isMounted = true

    async function checkAccess() {
      try {
        const exists = await hasOwner()
        if (!isMounted) return

        if (!exists) {
          setStatus('first-run')
          return
        }

        const needsRecovery = needsOwnerRecovery ? await needsOwnerRecovery() : false
        if (!isMounted) return

        setStatus(needsRecovery ? 'recovery' : 'ready')
      } catch {
        if (isMounted) setStatus('failed')
      }
    }

    void checkAccess()

    return () => {
      isMounted = false
    }
  }, [hasOwner, needsOwnerRecovery])

  if (status === 'checking') {
    return (
      <p role="status" className="p-6 text-stone-600">
        Preparando el dispositivo…
      </p>
    )
  }

  if (status === 'failed') {
    return (
      <p role="alert" className="p-6 text-red-800">
        No se pudo revisar el dispositivo. Recarga la app e intenta de nuevo.
      </p>
    )
  }

  if (status === 'recovery' && recoverAccess) {
    return (
      <RecoverAccessScreen
        onRecover={async (input) => {
          const result = await recoverAccess(input)
          if (result.ok) setStatus('ready')
          return result
        }}
      />
    )
  }

  if (status === 'first-run') {
    return (
      <FirstRunScreen
        onCreate={async (input) => {
          const result = await createOwner(input)
          if (result.ok) setStatus('ready')
          return result
        }}
      />
    )
  }

  return <>{children}</>
}
