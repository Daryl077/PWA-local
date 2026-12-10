import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Action, AuthService } from '../../../contracts/services'
import { createInventoryFake } from '../fake'
import { ExpirationAlerts } from './ExpirationAlerts'
import { InventoryScreen } from './InventoryScreen'

function createAuth(actions: Action[]): AuthService {
  return {
    currentUser: () => ({ id: 'u-1', name: 'Usuario', role: actions.includes('view_costs') ? 'owner' : 'seller', active: true }),
    login: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    logout: () => {}, lock: () => {}, can: (action) => actions.includes(action),
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

describe('ExpirationAlerts e InventoryScreen', () => {
  it('no monta ni consulta las alertas de vencimiento al Vendedor', () => {
    const listExpiringLots = vi.fn(async () => [])
    render(<ExpirationAlerts inventoryService={{ listExpiringLots }} auth={createAuth(['view_stock'])} today="2026-11-20" />)

    expect(screen.queryByRole('heading', { name: 'Próximos vencimientos' })).not.toBeInTheDocument()
    expect(listExpiringLots).not.toHaveBeenCalled()
  })

  it('muestra alertas y costos al Dueño', async () => {
    const listExpiringLots = vi.fn(async () => [{
      lotId: 'lot-1', productId: 'prod-1', productName: 'Vino tinto', expiryDate: '2026-11-25', daysLeft: 5, unitCostCents: 1234,
    }])
    render(<ExpirationAlerts inventoryService={{ listExpiringLots }} auth={createAuth(['view_costs'])} today="2026-11-20" />)

    expect(await screen.findByText('Vino tinto')).toBeInTheDocument()
    expect(screen.getByText('Costo unitario: Bs 12,34')).toBeInTheDocument()
    expect(listExpiringLots).toHaveBeenCalledWith('2026-11-20', 'owner')
  })

  it('filtra pestañas por permiso y no agrega productos de demostración', async () => {
    const auth = createAuth(['view_stock'])
    render(<InventoryScreen inventoryService={createInventoryFake()} auth={auth} today="2026-11-20" />)

    expect(screen.getByRole('tab', { name: 'Productos' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Lotes' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Combos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Categorías' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Vencimientos' })).not.toBeInTheDocument()
    expect(await screen.findByText('Todavía no hay productos.')).toBeInTheDocument()
  })

  it('habilita las pestañas administrativas para el Dueño', async () => {
    render(<InventoryScreen inventoryService={createInventoryFake()} auth={createAuth(['view_stock', 'manage_products', 'manage_categories', 'view_costs'])} today="2026-11-20" />)

    expect(screen.getByRole('tab', { name: 'Productos' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Lotes' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Combos' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Categorías' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Vencimientos' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Categorías' }))
    const categoryRegion = await screen.findByRole('region', { name: 'Categorías' })
    expect(within(categoryRegion).getByText('Inventario')).toBeInTheDocument()
    expect(categoryRegion).toHaveClass('max-w-3xl')
    fireEvent.click(screen.getByRole('tab', { name: 'Vencimientos' }))
    expect(await screen.findByText('No hay lotes próximos a vencer.')).toBeInTheDocument()
  })

  it('muestra en Lotes un producto creado desde Productos sin salir del inventario', async () => {
    const inventoryService = createInventoryFake()
    await inventoryService.createCategory({ name: 'Vinos', expiryAlertDays: 30 })
    render(<InventoryScreen inventoryService={inventoryService} auth={createAuth(['view_stock', 'manage_products', 'manage_categories', 'view_costs'])} today="2026-11-20" />)

    fireEvent.click(screen.getByRole('button', { name: 'Nuevo producto' }))
    expect(await screen.findByRole('option', { name: 'Vinos' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Categoría'), {
      target: { value: (screen.getByRole('option', { name: 'Vinos' }) as HTMLOptionElement).value },
    })
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Vino nuevo' } })
    fireEvent.change(screen.getByLabelText('Precio (Bs)'), { target: { value: '25' } })
    fireEvent.change(screen.getByLabelText('Costo (Bs)'), { target: { value: '18' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar producto' }))
    expect(await screen.findByText('Vino nuevo')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Lotes' }))

    expect(await screen.findByRole('option', { name: 'Vino nuevo' })).toBeInTheDocument()
  })
})
