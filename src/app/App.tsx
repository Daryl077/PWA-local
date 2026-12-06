import { useEffect, useMemo, useRef, useState } from 'react'

import type { UserInfo } from '../contracts/entities'
import type { Action, BackupService } from '../contracts/services'
import type { Storage } from '../contracts/storage'
import type { AppRoute } from './routes.tsx'
import { MoreMenu } from './MoreMenu.tsx'
import { RouteIcon } from './RouteIcon.tsx'

const roleLabels = { owner: 'Dueño', seller: 'Vendedor' } as const

const actionButtonClasses =
  'min-h-11 rounded-lg px-3 text-sm font-medium text-stone-700 ' +
  'hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600'

type RouteWithGroup = AppRoute & { group?: 'primary' | 'admin' }

type AppServices = {
  storage: Storage
  backup: BackupService
}

type Props = {
  user: UserInfo
  can: (action: Action) => boolean
  onLock: () => void
  onLogout: () => void
  routes?: readonly AppRoute[]
  services?: AppServices
}

function normalizeHash(hash: string): string {
  if (!hash || hash === '#' || hash === '#/') return '#/vender'
  return hash
}

function getRouteGroup(route: AppRoute): 'primary' | 'admin' {
  const explicit = (route as RouteWithGroup).group
  if (explicit === 'primary' || explicit === 'admin') {
    return explicit
  }
  const adminActions: Action[] = [
    'make_backup',
    'view_reports',
    'manage_sellers',
    'manage_categories',
    'manage_products',
    'receive_lot',
    'edit_prices',
    'adjust_stock',
    'registerwaste',
  ]
  return adminActions.includes(route.action) ? 'admin' : 'primary'
}

/** Recordatorio de copia de seguridad. */
function BackupReminder(props: { settings: unknown; backupService: BackupService }) {
  void props.settings
  void props.backupService
  return (
    <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
      Recordatorio diario: exporta una copia de seguridad y compártela con la Web Share API.
    </p>
  )
}

export default function App({
  user,
  can,
  onLock,
  onLogout,
  routes: routesProp,
  services,
}: Props) {
  const allRoutes = routesProp ?? ([] as readonly AppRoute[])
  const visibleRoutes = allRoutes.filter((route) => can(route.action))

  const [currentHash, setCurrentHash] = useState(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      return normalizeHash(window.location.hash)
    }
    return '#/vender'
  })

  const isReplacing = useRef(false)

  // Guardia de hash forzado: si el hash actual no pertenece a una ruta visible,
  // normaliza hacia la primera ruta visible sin añadir entrada al historial.
  useEffect(() => {
    const visiblePaths = visibleRoutes.map((r) => r.path)
    if (!visiblePaths.includes(currentHash)) {
      const fallbackPath = visibleRoutes[0]?.path
      if (fallbackPath && fallbackPath !== currentHash) {
        isReplacing.current = true
        window.history.replaceState(null, '', fallbackPath)
        setTimeout(() => {
          setCurrentHash(fallbackPath)
          isReplacing.current = false
        }, 0)
      }
    }
  }, [visibleRoutes, currentHash])

  useEffect(() => {
    function handleHashChange() {
      setCurrentHash(normalizeHash(window.location.hash))
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (
      !isReplacing.current &&
      typeof window !== 'undefined' &&
      window.location.hash !== currentHash
    ) {
      window.location.hash = currentHash
    }
  }, [currentHash])

  function navigate(path: string) {
    setCurrentHash(path)
  }

  const activeRoute = visibleRoutes.find((r) => r.path === currentHash) ?? visibleRoutes[0]

  const primaryRoutes = useMemo(
    () => visibleRoutes.filter((r) => getRouteGroup(r) === 'primary'),
    [visibleRoutes],
  )
  const adminRoutes = useMemo(
    () => visibleRoutes.filter((r) => getRouteGroup(r) === 'admin'),
    [visibleRoutes],
  )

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
            <button type="button" onClick={onLogout} className={actionButtonClasses}>
              Cerrar sesión
            </button>
          </div>
        </header>

        {services && can('make_backup') ? (
          <BackupReminder
            settings={services.storage.repositories.settings}
            backupService={services.backup}
          />
        ) : null}

        <main className="flex-1 px-4 pt-6 pb-24 md:px-8 md:pt-8 md:pb-8">
          {activeRoute?.render ? (
            activeRoute.render({ user, can })
          ) : null}
        </main>

        <nav
          aria-label="Navegación inferior"
          className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul
            className="grid"
            style={{ gridTemplateColumns: `repeat(${primaryRoutes.length}, minmax(0, 1fr))` }}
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
                <MoreMenu routes={adminRoutes} activePath={currentHash} onNavigate={navigate} />
              </li>
            ) : null}
          </ul>
        </nav>
      </div>
    </div>
  )
}
