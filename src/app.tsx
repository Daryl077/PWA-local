import { useEffect, useMemo, useSyncExternalStore } from 'react'

import type { IsoDate } from './contracts/common'
import type { UserInfo } from './contracts/entities'
import type { Action, AuthService } from './contracts/services'
import { BackupReminder } from './features/backup'
import { MoreMenu } from './app/MoreMenu'
import { RouteIcon } from './app/RouteIcon'
import { defaultRoutes } from './app/routes'
import type { AppRoute, AppServices } from './app/types'
import { useToday } from './shared/use-today'

const roleLabels = { owner: 'Dueño', seller: 'Vendedor' } as const

const actionButtonClasses =
  'min-h-11 rounded-lg px-3 text-sm font-medium text-stone-700 ' +
  'hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600'

type Props = {
  user: UserInfo
  can: (action: Action) => boolean
  onLock: () => void
  onLogout: (message?: string) => void
  auth?: AuthService
  services?: AppServices
  today?: IsoDate
  routes?: readonly AppRoute[]
}

function normalizeHash(hash: string): string {
  if (!hash || hash === '#' || hash === '#/') return '#/vender'
  return hash
}

function currentHashSnapshot(): string {
  if (typeof window === 'undefined') return '#/vender'
  return normalizeHash(window.location.hash)
}

function serverHashSnapshot(): string {
  return '#/vender'
}

function subscribeToHash(callback: () => void): () => void {
  window.addEventListener('hashchange', callback)
  window.addEventListener('popstate', callback)
  return () => {
    window.removeEventListener('hashchange', callback)
    window.removeEventListener('popstate', callback)
  }
}

function resolveAppToday(today: IsoDate | undefined, liveToday: IsoDate): IsoDate {
  return today ?? liveToday
}

export default function App({
  user,
  can,
  onLock,
  onLogout,
  auth,
  services,
  today,
  routes: routesProp,
}: Props) {
  const visibleRoutes = useMemo(
    () => (routesProp ?? defaultRoutes).filter((route) => can(route.action)),
    [routesProp, can],
  )
  const primaryRoutes = visibleRoutes.filter((route) => route.group === 'primary')
  const adminRoutes = visibleRoutes.filter((route) => route.group === 'admin')

  const currentHash = useSyncExternalStore(
    subscribeToHash,
    currentHashSnapshot,
    serverHashSnapshot,
  )
  const liveToday = useToday()
  const appToday = resolveAppToday(today, liveToday)

  // Guardia de hash forzado: una ruta no visible nunca se monta. Si el hash
  // no pertenece al usuario actual, se reemplaza por la primera ruta visible
  // sin agregar una entrada nueva al historial.
  useEffect(() => {
    if (visibleRoutes.length === 0) return

    const fallbackPath = visibleRoutes[0]?.path
    if (!fallbackPath) return
    if (visibleRoutes.some((route) => route.path === currentHash)) return

    if (typeof window !== 'undefined' && window.location.hash !== fallbackPath) {
      window.history.replaceState(null, '', fallbackPath)
      window.dispatchEvent(new Event('hashchange'))
    }
  }, [currentHash, visibleRoutes])

  function navigate(path: string) {
    if (!visibleRoutes.some((route) => route.path === path)) return
    if (typeof window === 'undefined') return

    window.history.pushState(null, '', path)
    window.dispatchEvent(new Event('hashchange'))
  }

  const activeRoute = visibleRoutes.find((route) => route.path === currentHash) ?? visibleRoutes[0]
  const bottomRouteCount = primaryRoutes.length + (adminRoutes.length > 0 ? 1 : 0)

  return (
    <div className="min-h-dvh bg-stone-100 text-stone-900 md:flex">
      <aside className="hidden border-r border-stone-200 bg-white md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:p-4">
        <p className="px-3 py-4 text-lg font-semibold">Licorería</p>
        <nav aria-label="Navegación lateral" className="mt-2">
          <ul className="space-y-1">
            {visibleRoutes.map((route) => {
              const isActive = route.path === activeRoute?.path
              return (
                <li key={route.path}>
                  <a
                    href={route.path}
                    onClick={(event) => {
                      event.preventDefault()
                      navigate(route.path)
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
                      isActive ? 'bg-amber-50 text-amber-900' : 'text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    <RouteIcon path={route.path} />
                    <span>{route.label}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      </aside>

      <div className="flex min-h-dvh flex-1 flex-col">
        <header className="flex min-h-14 items-center justify-between gap-2 border-b border-stone-200 bg-white px-4">
          <div>
            <p className="text-lg font-semibold">Licorería</p>
            <p className="text-xs text-stone-600">
              {user.name} · {roleLabels[user.role]}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={onLock} className={actionButtonClasses}>
              Bloquear
            </button>
            <button type="button" onClick={() => onLogout()} className={actionButtonClasses}>
              Cerrar sesión
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 pt-6 pb-24 md:px-8 md:pt-8 md:pb-8">
          {services && can('make_backup') ? (
            <div className="mb-4">
              <BackupReminder
                settings={services.storage.repositories.settings}
                backupService={services.backup}
              />
            </div>
          ) : null}

          {activeRoute?.render
            ? activeRoute.render({ user, can, auth, services, today: appToday, onLogout })
            : null}
        </main>

        <nav
          aria-label="Navegación inferior"
          className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul
            className="grid"
            style={{
              gridTemplateColumns: `repeat(${Math.max(bottomRouteCount, 1)}, minmax(0, 1fr))`,
            }}
          >
            {primaryRoutes.map((route) => {
              const isActive = route.path === activeRoute?.path
              return (
                <li key={route.path}>
                  <a
                    href={route.path}
                    onClick={(event) => {
                      event.preventDefault()
                      navigate(route.path)
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
                      isActive ? 'text-amber-700' : 'text-stone-500 hover:text-stone-800'
                    }`}
                  >
                    <RouteIcon path={route.path} />
                    <span>{route.label}</span>
                  </a>
                </li>
              )
            })}
            {adminRoutes.length > 0 ? (
              <li>
                <MoreMenu
                  routes={adminRoutes}
                  activePath={activeRoute?.path ?? currentHash}
                  onNavigate={navigate}
                />
              </li>
            ) : null}
          </ul>
        </nav>
      </div>
    </div>
  )
}
