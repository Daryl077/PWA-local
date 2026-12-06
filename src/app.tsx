import { useEffect, useState } from 'react'

import type { IsoDate } from './contracts/common'
import type { UserInfo } from './contracts/entities'
import type { Action, AuthService } from './contracts/services'
import { PrototypeScreen } from './app/PrototypeScreen'
import { defaultRoutes } from './app/routes'
import type { AppRoute, AppServices } from './app/types'

const roleLabels = { owner: 'Dueño', seller: 'Vendedor' } as const

const actionButtonClasses =
  'min-h-11 rounded-lg px-3 text-sm font-medium text-stone-700 ' +
  'hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600'

type Props = {
  user: UserInfo
  can: (action: Action) => boolean
  onLock: () => void
  onLogout: () => void
  auth?: AuthService
  services?: AppServices
  today?: IsoDate
  routes?: readonly AppRoute[]
}

function normalizeHash(hash: string): string {
  if (!hash || hash === '#' || hash === '#/') return '#/vender'
  return hash
}

function RouteIcon({ path }: { path: string }) {
  if (path === '#/inventario') {
    return (
      <svg className="size-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    )
  }
  if (path === '#/caja') {
    return (
      <svg className="size-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    )
  }
  if (path === '#/respaldo') {
    return (
      <svg className="size-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2 1.5 3 3.5 3h9c2 0 3.5-1 3.5-3V7M9 11l3 3m0 0l3-3m-3 3V4" />
      </svg>
    )
  }

  return (
    <svg className="size-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    </svg>
  )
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
  const visibleRoutes = (routesProp ?? defaultRoutes).filter((route) => can(route.action))
  const [currentHash, setCurrentHash] = useState(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      return normalizeHash(window.location.hash)
    }
    return '#/vender'
  })

  useEffect(() => {
    function handleHashChange() {
      setCurrentHash(normalizeHash(window.location.hash))
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash !== currentHash) {
      window.location.hash = currentHash
    }
  }, [currentHash])

  function navigate(path: string) {
    setCurrentHash(path)
  }

  const activeRoute = visibleRoutes.find((r) => r.path === currentHash) ?? visibleRoutes[0]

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

        <main className="flex-1 px-4 pt-6 pb-24 md:px-8 md:pt-8 md:pb-8">
          {activeRoute?.render ? (
            activeRoute.render({ user, can, auth, services, today })
          ) : activeRoute ? (
            <PrototypeScreen title={activeRoute.title} />
          ) : null}
        </main>

        <nav
          aria-label="Navegación inferior"
          className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul
            className="grid"
            style={{ gridTemplateColumns: `repeat(${visibleRoutes.length}, minmax(0, 1fr))` }}
          >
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
          </ul>
        </nav>
      </div>
    </div>
  )
}
