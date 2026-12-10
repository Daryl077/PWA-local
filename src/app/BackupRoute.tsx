import { useEffect, useState } from 'react'

import { RoleGuard, RouteGuard } from '../features/auth'
import { BackupScreen } from '../features/backup'
import { getStorageEstimate, SystemStatus } from '../features/system'
import type { RouteContext } from './types'

/**
 * Pantalla de respaldo del Dueño (RNF-PLA-06).
 * La guardia de rol evita que un Vendedor llegue al módulo aunque conozca el hash.
 */
export function BackupRoute({ user, can, services, onLogout, onAutoLockMinutesChange, schemaVersion }: RouteContext) {
  const [isStoragePersisted, setIsStoragePersisted] = useState<boolean | null>(null)

  useEffect(() => {
    void getStorageEstimate()
      .then(({ isPersisted }) => setIsStoragePersisted(isPersisted))
      .catch(() => setIsStoragePersisted(null))
  }, [])

  return (
    <RouteGuard user={user}>
      <RoleGuard can={can} action="make_backup">
        <section className="mx-auto max-w-3xl space-y-6">
          <header>
            <p className="text-sm font-semibold tracking-wide text-amber-700 uppercase">Licorería</p>
            <h1 className="mt-1 text-2xl font-semibold text-stone-900">Respaldo</h1>
          </header>

          {services ? (
            <BackupScreen
              backupService={services.backup}
              getCurrentSnapshot={() => services.storage.exportSnapshot()}
              settings={services.storage.repositories.settings}
              onAutoLockMinutesChange={onAutoLockMinutesChange}
              onRestored={onLogout}
            />
          ) : (
            <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
              El respaldo todavía no está disponible. Faltan los servicios internos de la
              aplicación. Cierra sesión y vuelve a entrar para intentarlo otra vez.
            </p>
          )}

          {isStoragePersisted === false ? (
            <p className="text-sm text-stone-600">Instala la app en tu pantalla de inicio para proteger mejor tus datos.</p>
          ) : null}
          <SystemStatus schemaVersion={schemaVersion} />
        </section>
      </RoleGuard>
    </RouteGuard>
  )
}
