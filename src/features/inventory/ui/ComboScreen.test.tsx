import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { Action, AuthService } from '../../../contracts/services'
import { MemoryStorage } from '../testing/memory-storage'
import { InventoryServiceImpl } from '../domain/inventory-service'
import { ComboScreen } from './ComboScreen'

function createAuth(actions: Action[]): AuthService {
  return {
    currentUser: () => ({ id: 'owner-1', name: 'Dueño', role: actions.includes('manage_products') ? 'owner' : 'seller', active: true }),
    login: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    logout: () => {}, lock: () => {}, can: (action) => actions.includes(action),
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

describe('ComboScreen', () => {
  it('crea, edita y desactiva un combo y muestra suma normal y descuento (RF-POS-07)', async () => {
    const storage = new MemoryStorage()
    const category = { id: 'category-1', name: 'Bebidas', expiryAlertDays: 30 }
    await storage.categories.put(category)
    const products = [
      { id: 'ron', name: 'Ron', categoryId: category.id, priceCents: 8000, costCents: 6000, minStock: 0, isFavorite: false, active: true },
      { id: 'cola', name: 'Coca-Cola 2 L', categoryId: category.id, priceCents: 1500, costCents: 1100, minStock: 0, isFavorite: false, active: true },
      { id: 'ice', name: 'Hielo', categoryId: category.id, priceCents: 500, costCents: 250, minStock: 0, isFavorite: false, active: true },
    ]
    for (const product of products) await storage.products.put(product)
    const service = new InventoryServiceImpl(storage, createAuth(['manage_products']))
    render(<ComboScreen inventoryService={service} auth={createAuth(['manage_products'])} today="2026-12-01" />)

    fireEvent.change(await screen.findByLabelText('Nombre del combo'), { target: { value: 'Combo fiesta' } })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar producto' }))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar producto' }))
    const productSelectors = screen.getAllByLabelText(/Producto del componente/)
    fireEvent.change(productSelectors[0]!, { target: { value: 'ron' } })
    fireEvent.change(productSelectors[1]!, { target: { value: 'cola' } })
    fireEvent.change(productSelectors[2]!, { target: { value: 'ice' } })
    fireEvent.change(screen.getAllByLabelText(/Cantidad del componente/)[0]!, { target: { value: '1' } })
    fireEvent.change(screen.getAllByLabelText(/Cantidad del componente/)[1]!, { target: { value: '1' } })
    fireEvent.change(screen.getAllByLabelText(/Cantidad del componente/)[2]!, { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('Precio del combo (Bs)'), { target: { value: '90' } })

    expect(screen.getByText('Precio normal: Bs 100,00')).toBeInTheDocument()
    expect(screen.getByText('Descuento: Bs 10,00')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar combo' }))
    expect(await screen.findByText('Combo fiesta')).toBeInTheDocument()
    const saved = (await storage.combos.list())[0]!
    expect(saved).toMatchObject({ priceCents: 9000, active: true, components: [
      { productId: 'ron', quantity: 1 }, { productId: 'cola', quantity: 1 }, { productId: 'ice', quantity: 1 },
    ] })

    const card = screen.getByRole('region', { name: 'Combo fiesta' })
    fireEvent.click(within(card).getByRole('button', { name: 'Editar combo' }))
    fireEvent.change(screen.getByLabelText('Precio del combo (Bs)'), { target: { value: '89' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar combo' }))
    expect(await screen.findByText('Precio: Bs 89,00')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: 'Desactivar combo' }))
    expect(await screen.findByText('Inactivo')).toBeInTheDocument()
  })

  it('reactiva un combo inactivo (RF-POS-07)', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'category-1', name: 'Bebidas', expiryAlertDays: 30 })
    await storage.products.put({ id: 'ron', name: 'Ron', categoryId: 'category-1', priceCents: 8000, costCents: 6000, minStock: 0, isFavorite: false, active: true })
    await storage.combos.put({ id: 'combo-1', name: 'Fiesta', priceCents: 9000, active: false, components: [{ productId: 'ron', quantity: 1 }] })
    const service = new InventoryServiceImpl(storage, createAuth(['manage_products']))
    render(<ComboScreen inventoryService={service} auth={createAuth(['manage_products'])} today="2026-12-01" />)

    const card = await screen.findByRole('region', { name: 'Fiesta' })
    expect(within(card).getByText('Inactivo')).toBeInTheDocument()
    fireEvent.click(within(card).getByRole('button', { name: 'Activar combo' }))

    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Fiesta' })).queryByText('Inactivo')).not.toBeInTheDocument())
  })

  it('pide confirmación antes de eliminar y no borra al cancelar (RF-POS-07)', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'category-1', name: 'Bebidas', expiryAlertDays: 30 })
    await storage.products.put({ id: 'ron', name: 'Ron', categoryId: 'category-1', priceCents: 8000, costCents: 6000, minStock: 0, isFavorite: false, active: true })
    await storage.combos.put({ id: 'combo-1', name: 'Fiesta', priceCents: 9000, active: true, components: [{ productId: 'ron', quantity: 1 }] })
    const service = new InventoryServiceImpl(storage, createAuth(['manage_products']))
    render(<ComboScreen inventoryService={service} auth={createAuth(['manage_products'])} today="2026-12-01" />)

    const card = await screen.findByRole('region', { name: 'Fiesta' })
    fireEvent.click(within(card).getByRole('button', { name: 'Eliminar combo' }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('¿Eliminar el combo Fiesta?')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))

    expect(screen.getByRole('region', { name: 'Fiesta' })).toBeInTheDocument()
    await expect(storage.combos.get('combo-1')).resolves.toBeDefined()
  })

  it('elimina el combo al confirmar el diálogo (RF-POS-07)', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put({ id: 'category-1', name: 'Bebidas', expiryAlertDays: 30 })
    await storage.products.put({ id: 'ron', name: 'Ron', categoryId: 'category-1', priceCents: 8000, costCents: 6000, minStock: 0, isFavorite: false, active: true })
    await storage.combos.put({ id: 'combo-1', name: 'Fiesta', priceCents: 9000, active: true, components: [{ productId: 'ron', quantity: 1 }] })
    const service = new InventoryServiceImpl(storage, createAuth(['manage_products']))
    render(<ComboScreen inventoryService={service} auth={createAuth(['manage_products'])} today="2026-12-01" />)

    const card = await screen.findByRole('region', { name: 'Fiesta' })
    fireEvent.click(within(card).getByRole('button', { name: 'Eliminar combo' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Eliminar combo' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: 'Fiesta' })).not.toBeInTheDocument())
    await expect(storage.combos.get('combo-1')).resolves.toBeUndefined()
  })
})
