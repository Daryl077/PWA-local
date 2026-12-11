// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { Setting } from '../contracts/entities'
import type { Action } from '../contracts/services'
import type { Repository } from '../contracts/storage'
import App from '../app'
import type { AppRoute, AppServices } from './types'

beforeAll(() => {
  vi.stubGlobal('crypto', webcrypto)
})

const testRoutes: readonly AppRoute[] = [
  {
    path: '#/vender',
    label: 'Vender',
    title: 'Punto de venta',
    action: 'sell',
    group: 'primary',
    render: () => <div data-testid="vender">Vender</div>,
  },
  {
    path: '#/caja',
    label: 'Caja',
    title: 'Caja',
    action: 'open_own_cash',
    group: 'primary',
    render: () => <div data-testid="caja">Caja</div>,
  },
  {
    path: '#/inventario',
    label: 'Inventario',
    title: 'Inventario',
    action: 'view_stock',
    group: 'primary',
    render: () => <div data-testid="inventario">Inventario</div>,
  },
  {
    path: '#/compras',
    label: 'Compras',
    title: 'Compras',
    action: 'manage_purchases',
    group: 'admin',
    render: () => <div data-testid="compras">Compras</div>,
  },
  {
    path: '#/reportes',
    label: 'Reportes',
    title: 'Reportes',
    action: 'view_reports',
    group: 'admin',
    render: () => <div data-testid="reportes">Reportes</div>,
  },
  {
    path: '#/respaldo',
    label: 'Respaldo',
    title: 'Respaldo',
    action: 'make_backup',
    group: 'admin',
    render: () => <div data-testid="respaldo">Respaldo</div>,
  },
]

const settings: Repository<Setting> = {
  get: async () => undefined,
  list: async () => [],
  put: async () => {},
  delete: async () => {},
}

const testServices = {
  storage: { repositories: { settings } },
  backup: { exportBackup: async () => new Blob(['{}']) },
} as unknown as AppServices

type RoleName = 'owner' | 'seller'

function makeCan(role: RoleName) {
  return (action: Action) => {
    if (role === 'owner') return true
    return ['sell', 'open_own_cash', 'view_stock'].includes(action)
  }
}

function shellElement({
  role = 'owner',
  name,
  routes = testRoutes,
  services = testServices,
}: {
  role?: RoleName
  name?: string
  routes?: readonly AppRoute[]
  services?: AppServices
}) {
  const user = {
    id: 'u-1',
    name: name ?? (role === 'owner' ? 'Ana' : 'Beto'),
    role,
    active: true,
  }

  return (
    <App
      user={user}
      can={makeCan(role)}
      onLock={vi.fn()}
      onLogout={vi.fn()}
      routes={routes}
      services={services}
    />
  )
}

function renderShell({
  role = 'owner',
  name,
  hash = '#/vender',
  routes = testRoutes,
  services = testServices,
}: {
  role?: RoleName
  name?: string
  hash?: string
  routes?: readonly AppRoute[]
  services?: AppServices
} = {}) {
  cleanup()
  window.location.hash = hash
  return render(shellElement({ role, name, routes, services }))
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.location.hash = ''
})

describe('MoreMenu', () => {
  it('no renderiza nada cuando no hay rutas admin', () => {
    renderShell({
      role: 'seller',
      routes: testRoutes.filter((route) => route.group === 'primary'),
    })

    expect(screen.queryByRole('button', { name: 'Más' })).not.toBeInTheDocument()
    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
  })

  it('abre y cierra el menú con aria-expanded y aria-controls', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    const botonMas = screen.getByRole('button', { name: 'Más' })

    expect(botonMas).toHaveAttribute('aria-expanded', 'false')
    expect(botonMas).toHaveAttribute('aria-controls', 'mobile-more-menu')

    fireEvent.click(botonMas)
    expect(botonMas).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('mobile-more-menu')).toBeInTheDocument()

    fireEvent.click(botonMas)
    expect(botonMas).toHaveAttribute('aria-expanded', 'false')
  })

  it('cierra con Escape y devuelve el foco al botón Más', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    const botonMas = screen.getByRole('button', { name: 'Más' })

    fireEvent.click(botonMas)
    expect(document.getElementById('mobile-more-menu')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(botonMas)
  })

  it('cierra con clic fuera y devuelve el foco al botón Más', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    const botonMas = screen.getByRole('button', { name: 'Más' })

    fireEvent.click(botonMas)
    expect(document.getElementById('mobile-more-menu')).toBeInTheDocument()

    fireEvent.mouseDown(document.body)

    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(botonMas)
  })

  it('resalta el botón Más cuando una ruta admin está activa', () => {
    renderShell({ role: 'owner', hash: '#/compras' })

    expect(screen.getByRole('button', { name: 'Más' })).toHaveClass('text-amber-700')
  })

  it('navega y cierra el menú al seleccionar una ruta admin', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    fireEvent.click(screen.getByRole('button', { name: 'Más' }))

    const menu = document.getElementById('mobile-more-menu')
    expect(menu).not.toBeNull()
    fireEvent.click(within(menu as HTMLElement).getByRole('menuitem', { name: /Compras/ }))

    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(screen.getByTestId('compras')).toBeInTheDocument()
  })

  it('cierra con touchStart fuera y devuelve el foco al botón Más', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    const botonMas = screen.getByRole('button', { name: 'Más' })

    fireEvent.click(botonMas)
    expect(document.getElementById('mobile-more-menu')).toBeInTheDocument()

    fireEvent.touchStart(document.body)

    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(botonMas)
  })

  it('un touchStart dentro del menú no lo cierra y la opción sigue navegando', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    fireEvent.click(screen.getByRole('button', { name: 'Más' }))

    const menu = document.getElementById('mobile-more-menu')
    expect(menu).not.toBeNull()
    const opcionCompras = within(menu as HTMLElement).getByRole('menuitem', { name: /Compras/ })

    fireEvent.touchStart(opcionCompras)
    expect(document.getElementById('mobile-more-menu')).toBeInTheDocument()

    fireEvent.click(opcionCompras)
    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(screen.getByTestId('compras')).toBeInTheDocument()
  })

  it('tocar el botón Más lo abre y lo cierra como hoy', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    const botonMas = screen.getByRole('button', { name: 'Más' })

    fireEvent.touchStart(botonMas)
    fireEvent.click(botonMas)
    expect(botonMas).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('mobile-more-menu')).toBeInTheDocument()

    fireEvent.touchStart(botonMas)
    expect(document.getElementById('mobile-more-menu')).toBeInTheDocument()

    fireEvent.click(botonMas)
    expect(botonMas).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
  })

  it('cierra el menú al seleccionar la misma ruta admin activa', () => {
    renderShell({ role: 'owner', hash: '#/respaldo' })
    fireEvent.click(screen.getByRole('button', { name: 'Más' }))

    const menu = document.getElementById('mobile-more-menu')
    expect(menu).not.toBeNull()
    fireEvent.click(within(menu as HTMLElement).getByRole('menuitem', { name: /Respaldo/ }))

    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(screen.getByTestId('respaldo')).toBeInTheDocument()
  })
})

describe('Roles', () => {
  it('no repite Dueño cuando ese es el nombre configurado', () => {
    renderShell({ role: 'owner', name: 'Dueño' })

    expect(screen.getByText('Dueño')).toBeInTheDocument()
    expect(screen.queryByText('Dueño · Dueño')).not.toBeInTheDocument()
  })

  it('Vendedor ve 3 enlaces principales y no ve Más ni BackupReminder', () => {
    renderShell({ role: 'seller' })

    const bottomNav = screen.getByRole('navigation', { name: 'Navegación inferior' })
    expect(within(bottomNav).getAllByRole('link')).toHaveLength(3)
    expect(within(bottomNav).queryByRole('button', { name: 'Más' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Exportar respaldo ahora/i })).not.toBeInTheDocument()
  })

  it('Dueño ve Más, rutas admin y BackupReminder', async () => {
    renderShell({ role: 'owner' })

    const bottomNav = screen.getByRole('navigation', { name: 'Navegación inferior' })
    expect(within(bottomNav).getAllByRole('link')).toHaveLength(3)
    expect(within(bottomNav).getByRole('button', { name: 'Más' })).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /Exportar respaldo ahora/i }),
    ).toBeInTheDocument()
  })
})

describe('Guardia de hash forzado', () => {
  it('Vendedor en #/compras es redirigido a #/vender con replaceState', async () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState')

    renderShell({ role: 'seller', hash: '#/compras' })

    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '#/vender')
    await waitFor(() => expect(window.location.hash).toBe('#/vender'))
    expect(screen.queryByTestId('compras')).not.toBeInTheDocument()
    expect(screen.getByTestId('vender')).toBeInTheDocument()
  })

  it('Cambio de usuario sin recargar: Dueño en #/compras, luego Vendedor redirige a #/vender', async () => {
    const view = renderShell({ role: 'owner', hash: '#/compras' })
    expect(screen.getByTestId('compras')).toBeInTheDocument()

    const replaceStateSpy = vi.spyOn(window.history, 'replaceState')
    view.rerender(shellElement({ role: 'seller' }))

    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '#/vender')
    await waitFor(() => expect(window.location.hash).toBe('#/vender'))
    expect(screen.queryByTestId('compras')).not.toBeInTheDocument()
    expect(screen.getByTestId('vender')).toBeInTheDocument()
  })
})
