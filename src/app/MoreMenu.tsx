import { useCallback, useEffect, useRef, useState } from 'react'

import type { AppRoute } from './types'
import { RouteIcon } from './RouteIcon'

export type MoreMenuProps = {
  routes: readonly AppRoute[]
  activePath: string
  onNavigate: (path: string) => void
}

export function MoreMenu({ routes, activePath, onNavigate }: MoreMenuProps) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)
  const hasAdminActive = routes.some((route) => route.path === activePath)

  const closeMenu = useCallback(() => {
    setOpen(false)
    buttonRef.current?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && open) {
        closeMenu()
      }
    }

    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (
        open &&
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        closeMenu()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside, { passive: true })
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
    }
  }, [open, closeMenu])

  if (routes.length === 0) {
    return null
  }

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-more-menu"
        className={`flex min-h-11 items-center justify-center gap-1 px-1 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
          hasAdminActive ? 'text-amber-700 bg-amber-50' : 'text-stone-500 hover:text-stone-800 hover:bg-stone-100'
        }`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span>Más</span>
      </button>
      {open ? (
        <ul
          ref={menuRef}
          id="mobile-more-menu"
          role="menu"
          className="absolute bottom-full right-2 z-20 mb-2 w-48 max-w-[calc(100vw-1rem)] rounded-lg border border-stone-300 bg-white shadow-lg"
        >
          {routes.map((route) => {
            const isActive = route.path === activePath
            return (
              <li key={route.path} role="none">
                <a
                  href={route.path}
                  role="menuitem"
                  onClick={(event) => {
                    event.preventDefault()
                    onNavigate(route.path)
                    setOpen(false)
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-11 items-center justify-center gap-1 px-1 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
                    isActive ? 'text-amber-700 bg-amber-50' : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <RouteIcon path={route.path} />
                  <span>{route.label}</span>
                </a>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
