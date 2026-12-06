// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { webcrypto } from 'node:crypto'
import { fireEvent, render, screen, cleanup, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Action } from '../contracts/services'
import type { AppRoute } from '../app/routes.tsx'
import App from '../app'

beforeAll(() => {
  vi.stubGlobal('crypto', webcrypto)
})

const testRoutes: readonly AppRoute[] = [
  { path: '#/vender', label: 'Vender', title: 'Vender', action: 'sell', group: 'primary', render: () => <div data-testid="vender">Vender</div> },
  { path: '#/inventario', label: 'Inventario', title: 'Inventario', action: 'view_stock', group: 'primary', render: () => <div data-testid="inventario">Inventario</div> },
  { path: '#/caja', label: 'Caja', title: 'Caja', action: 'open_own_cash', group: 'primary', render: () => <div data-testid="caja">Caja</div> },
  { path: '#/compras', label: 'Compras', title: 'Compras', action: 'receive_lot', group: 'admin', render: () => <div data-testid="compras">Compras</div> },
  { path: '#/reportes', label: 'Reportes', title: 'Reportes', action: 'view_reports', group: 'admin', render: () => <div data-testid="reportes">Reportes</div> },
  { path: '#/respaldo', label: 'Respaldo', title: 'Respaldo', action: 'make_backup', group: 'admin', render: () => <div data-testid="respaldo">Respaldo</div> },
]

const mockServices = {
  storage: { repositories: { settings: {} } },
  backup: {},
}

function makeCan(role: 'owner' | 'seller') {
  return (action: Action) => {
    if (role === 'owner') return true
    return ['sell', 'view_stock', 'open_own_cash'].includes(action)
  }
}

function renderShell({
  role = 'owner',
  hash = '#/vender',
  routes = testRoutes,
  services = mockServices,
}: {
  role?: 'owner' | 'seller'
  hash?: string
  routes?: readonly AppRoute[]
  services?: typeof mockServices
} = {}) {
  cleanup()
  window.location.hash = hash
  const user = { id: 'u-1', name: role === 'owner' ? 'Ana' : 'Beto', role, active: true }
  const can = makeCan(role)
  return render(
    <App
      user={user}
      can={can}
      onLock={vi.fn()}
      onLogout={vi.fn()}
      routes={routes}
      services={services as never}
    />,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  window.location.hash = ''
})

describe('MoreMenu', () => {
  it('no renderiza nada cuando no hay rutas admin', () => {
    renderShell({ role: 'seller', routes: testRoutes.filter((r) => r.group === 'primary') })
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

    fireEvent.mouseDown(document.body, { target: document.body })
    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(botonMas)
  })

  it('resalta el botón Más cuando una ruta admin está activa', () => {
    renderShell({ role: 'owner', hash: '#/compras' })
    const botonMas = screen.getByRole('button', { name: 'Más' })
    expect(botonMas).toHaveClass('text-amber-700')
  })

  it('navega y cierra el menú al seleccionar una ruta admin', () => {
    renderShell({ role: 'owner', hash: '#/vender' })
    const botonMas = screen.getByRole('button', { name: 'Más' })
    fireEvent.click(botonMas)

    // Buscar el enlace "Compras" dentro del menú (no en el sidebar)
    const menu = document.getElementById('mobile-more-menu')!
    const enlaceCompras = menu.querySelector('a[href="#/compras"]')!
    fireEvent.click(enlaceCompras)

    expect(document.getElementById('mobile-more-menu')).not.toBeInTheDocument()
    expect(screen.getByTestId('compras')).toBeInTheDocument()
  })
})

describe('Roles', () => {
  it('Vendedor ve 3 enlaces principales y no ve Más ni BackupReminder', () => {
    renderShell({ role: 'seller' })
    // Usar getAllByText porque el texto aparece en sidebar, main y barra inferior
    expect(screen.getAllByText('Vender')).toHaveLength(3)
    expect(screen.getAllByText('Inventario')).toHaveLength(2)
    expect(screen.getAllByText('Caja')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Más' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Recordatorio diario/)).not.toBeInTheDocument()
  })

  it('Dueño ve Más, rutas admin y BackupReminder', () => {
    renderShell({ role: 'owner' })
    expect(screen.getByRole('button', { name: 'Más' })).toBeInTheDocument()
    expect(screen.getByText(/Recordatorio diario/)).toBeInTheDocument()
  })
})

describe('Guardia de hash forzado', () => {
  it('Vendedor en #/compras es redirigido a #/vender con replaceState', () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState')
    renderShell({ role: 'seller', hash: '#/compras' })

    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '#/vender')

    // Esperar a que el efecto de setCurrentHash se ejecute
    waitFor(() => {
      expect(window.location.hash).toBe('#/vender')
    })

    expect(screen.queryByTestId('compras')).not.toBeInTheDocument()
    expect(screen.getByTestId('vender')).toBeInTheDocument()
  })

  it('Cambio de usuario sin recargar: Dueño en #/compras, luego Vendedor redirige a #/vender', () => {
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState')

    renderShell({ role: 'owner', hash: '#/compras' })
    expect(screen.getByTestId('compras')).toBeInTheDocument()

    renderShell({ role: 'seller', hash: '#/compras' })

    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '#/vender')

    waitFor(() => {
      expect(window.location.hash).toBe('#/vender')
    })

    expect(screen.queryByTestId('compras')).not.toBeInTheDocument()
    expect(screen.getByTestId('vender')).toBeInTheDocument()
  })
})
