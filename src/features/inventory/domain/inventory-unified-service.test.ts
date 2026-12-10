import { describe, expect, it } from 'vitest'

import type { AuthService } from '../../../contracts/services'
import type { Category, Product, StockMovement } from '../../../contracts/entities'
import { MemoryStorage } from '../testing/memory-storage'
import { InventoryServiceImpl } from './inventory-service'

const category: Category = { id: 'category-1', name: 'Cervezas', expiryAlertDays: 20 }
const product: Product = {
  id: 'product-1',
  name: 'Cerveza',
  categoryId: category.id,
  priceCents: 1500,
  costCents: 900,
  minStock: 3,
  isFavorite: false,
  active: true,
}

function createAuth(canManageProducts = true, canViewCosts = true, role: 'owner' | 'seller' = 'owner'): AuthService {
  const user = { id: `${role}-1`, name: role === 'owner' ? 'Dueño' : 'Vendedor', role, active: true }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {},
    lock: () => {},
    can: (action) => {
      if (action === 'manage_products') return canManageProducts
      if (action === 'view_costs') return canViewCosts
      return true
    },
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

describe('InventoryServiceImpl unificado', () => {
  it('el Dueño crea, edita y desactiva una presentación sin borrarla', async () => {
    const storage = new MemoryStorage()
    await storage.products.put(product)
    const service = new InventoryServiceImpl(storage, createAuth())

    const created = await service.createPresentation({
      productId: product.id, name: 'Caja x12', unitsPerPresentation: 12, priceCents: 15_000,
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    const edited = await service.updatePresentation({ id: created.value.id, priceCents: 15_050 })
    expect(edited).toMatchObject({ ok: true, value: { priceCents: 15_050, active: true } })
    const deactivated = await service.updatePresentation({ id: created.value.id, active: false })
    expect(deactivated).toMatchObject({ ok: true, value: { active: false } })
    await expect(storage.repositories.presentations.get(created.value.id)).resolves.toMatchObject({
      productId: product.id, name: 'Caja x12', active: false,
    })
  })

  it('rechaza la gestión de presentaciones a un Vendedor en el caso de uso', async () => {
    const storage = new MemoryStorage()
    await storage.products.put(product)
    const sellerService = new InventoryServiceImpl(storage, createAuth(false, false, 'seller'))

    const created = await sellerService.createPresentation({
      productId: product.id, name: 'Caja x12', unitsPerPresentation: 12, priceCents: 15_000,
    })
    expect(created).toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    const seeded = { id: 'presentation-1', productId: product.id, name: 'Caja x12', unitsPerPresentation: 12, priceCents: 15_000, active: true }
    await storage.repositories.presentations.put(seeded)
    const updated = await sellerService.updatePresentation({ id: seeded.id, active: false })
    expect(updated).toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await expect(storage.repositories.presentations.get(seeded.id)).resolves.toMatchObject({ active: true })
  })

  it('rechaza presentaciones con menos de 2 unidades (R-12)', async () => {
    const storage = new MemoryStorage()
    await storage.products.put(product)
    const service = new InventoryServiceImpl(storage, createAuth())

    const result = await service.createPresentation({
      productId: product.id, name: 'Caja x1', unitsPerPresentation: 1, priceCents: 1500,
    })

    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_PRESENTATION' } })
    await expect(storage.repositories.presentations.list()).resolves.toEqual([])
  })

  it('el Dueño crea, edita y desactiva combos conservando sus componentes', async () => {
    const storage = new MemoryStorage()
    await storage.products.put(product)
    const service = new InventoryServiceImpl(storage, createAuth())
    const components = [{ productId: product.id, quantity: 2 }]

    const created = await service.createCombo({ name: 'Dos cervezas', priceCents: 2500, components })
    expect(created).toMatchObject({ ok: true, value: { active: true, components } })
    if (!created.ok) return
    const updated = await service.updateCombo({ id: created.value.id, priceCents: 2400 })
    expect(updated).toMatchObject({ ok: true, value: { priceCents: 2400, components } })
    const deactivated = await service.updateCombo({ id: created.value.id, active: false })
    expect(deactivated).toMatchObject({ ok: true, value: { active: false, components } })
    await expect(storage.repositories.combos.get(created.value.id)).resolves.toMatchObject({ active: false, components })
  })

  it('calcula combos disponibles con el mínimo de stock por cantidad requerida', async () => {
    const storage = new MemoryStorage()
    await storage.products.put(product)
    const service = new InventoryServiceImpl(storage, createAuth())
    await service.receiveLot({ productId: product.id, quantity: 5, expiryDate: '2027-01-01', unitCostCents: 800, userId: 'owner-1' })
    const created = await service.createCombo({
      name: 'Dos cervezas', priceCents: 2500, components: [{ productId: product.id, quantity: 2 }],
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    await expect(service.getComboAvailability(created.value.id, '2026-12-01')).resolves.toMatchObject({
      ok: true, value: { availableQuantity: 2 },
    })
  })

  it('rechaza la gestión de combos al Vendedor en el caso de uso', async () => {
    const storage = new MemoryStorage()
    await storage.products.put(product)
    const sellerService = new InventoryServiceImpl(storage, createAuth(false, false, 'seller'))
    const created = await sellerService.createCombo({
      name: 'Combo', priceCents: 2500, components: [{ productId: product.id, quantity: 2 }],
    })
    expect(created).toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await storage.combos.put({ id: 'combo-existing', name: 'Combo', priceCents: 2500, active: true, components: [{ productId: product.id, quantity: 2 }] })
    const updated = await sellerService.updateCombo({ id: 'combo-existing', active: false })
    expect(updated).toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await expect(storage.combos.get('combo-existing')).resolves.toMatchObject({ active: true })
  })

  it('devuelve productos sin costo numérico cuando no hay permiso view_costs', async () => {
    const storage = new MemoryStorage()
    await storage.products.put(product)
    const service = new InventoryServiceImpl(storage, createAuth(true, false))

    await expect(service.listProducts()).resolves.toMatchObject([
      { id: product.id, costCents: null },
    ])
  })

  it('devuelve lotes sin costo numérico cuando no hay permiso view_costs', async () => {
    const storage = new MemoryStorage()
    const lot = { id: 'lot-a', productId: product.id, expiryDate: '2027-01-01', unitCostCents: 800, receivedAt: '2026-11-01T10:00:00.000Z' }
    await storage.lots.put(lot)
    const service = new InventoryServiceImpl(storage, createAuth(true, false))

    await expect(service.listLots()).resolves.toMatchObject([
      { id: lot.id, unitCostCents: null },
    ])
  })

  it('devuelve los costos de productos y lotes al Dueño', async () => {
    const storage = new MemoryStorage()
    const lot = { id: 'lot-owner', productId: product.id, expiryDate: '2027-01-01', unitCostCents: 800, receivedAt: '2026-11-01T10:00:00.000Z' }
    await storage.products.put(product)
    await storage.lots.put(lot)
    const service = new InventoryServiceImpl(storage, createAuth())

    await expect(service.listProducts()).resolves.toMatchObject([
      { id: product.id, costCents: product.costCents },
    ])
    await expect(service.listLots()).resolves.toMatchObject([
      { id: lot.id, unitCostCents: lot.unitCostCents },
    ])
  })

  it('usa view_costs de AuthService y no el viewerRole informado', async () => {
    const storage = new MemoryStorage()
    const service = new InventoryServiceImpl(storage, createAuth(true, false))
    await storage.categories.put(category)
    await storage.products.put(product)
    await storage.lots.put({ id: 'lot-a', productId: product.id, expiryDate: '2026-11-25', unitCostCents: 800, receivedAt: '2026-11-01T10:00:00.000Z' })
    await storage.stockMovements.add({ id: 'move-a', productId: product.id, lotId: 'lot-a', occurredAt: '2026-11-01T10:00:00.000Z', userId: 'owner-1', type: 'receipt', quantity: 5 })

    await expect(service.listExpiringLots('2026-11-20', 'owner')).resolves.toMatchObject([
      { unitCostCents: null },
    ])
  })

  it('devuelve los costos al Dueño aunque viewerRole diga seller', async () => {
    const storage = new MemoryStorage()
    const service = new InventoryServiceImpl(storage, createAuth())
    await storage.categories.put(category)
    await storage.products.put(product)
    await storage.lots.put({ id: 'lot-a', productId: product.id, expiryDate: '2026-11-25', unitCostCents: 800, receivedAt: '2026-11-01T10:00:00.000Z' })
    await storage.stockMovements.add({ id: 'move-a', productId: product.id, lotId: 'lot-a', occurredAt: '2026-11-01T10:00:00.000Z', userId: 'owner-1', type: 'receipt', quantity: 5 })

    await expect(service.listExpiringLots('2026-11-20', 'seller')).resolves.toMatchObject([
      { unitCostCents: 800 },
    ])
  })

  it('lista lotes por producto y movimientos por rango de fecha', async () => {
    const storage = new MemoryStorage()
    const service = new InventoryServiceImpl(storage, createAuth())
    const lotA = { id: 'lot-a', productId: product.id, expiryDate: '2027-01-01', unitCostCents: 800, receivedAt: '2026-11-01T10:00:00.000Z' }
    const lotB = { ...lotA, id: 'lot-b', productId: 'product-2' }
    const movement: StockMovement = {
      id: 'move-1', productId: product.id, lotId: lotA.id, occurredAt: '2026-11-02T10:00:00.000Z', userId: 'owner-1', type: 'receipt', quantity: 5,
    }
    await storage.lots.put(lotA)
    await storage.lots.put(lotB)
    await storage.stockMovements.add(movement)

    await expect(service.listLots(product.id)).resolves.toEqual([lotA])
    await expect(service.listMovements({ productId: product.id, from: '2026-11-02T00:00:00.000Z' })).resolves.toEqual([movement])
    await expect(service.listMovements({ to: '2026-11-01T23:59:59.000Z' })).resolves.toEqual([])
  })

  it('permite crear producto y lo desactiva al borrar si tiene movimientos', async () => {
    const storage = new MemoryStorage()
    await storage.categories.put(category)
    const service = new InventoryServiceImpl(storage, createAuth())
    const created = await service.createProduct({
      name: product.name,
      categoryId: product.categoryId,
      priceCents: product.priceCents,
      costCents: product.costCents,
      minStock: product.minStock,
      isFavorite: product.isFavorite,
      active: product.active,
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    await storage.stockMovements.add({
      id: 'move-1', productId: created.value.id, lotId: 'lot-1', occurredAt: '2026-11-02T10:00:00.000Z', userId: 'owner-1', type: 'receipt', quantity: 1,
    })
    const deleted = await service.deleteProduct(created.value.id)
    expect(deleted.ok).toBe(true)
    await expect(storage.products.get(created.value.id)).resolves.toMatchObject({ active: false })
  })

  it('filtra costos de lotes de vencimiento para vendedores', async () => {
    const storage = new MemoryStorage()
    const sellerAuth = createAuth(true, false)
    const service = new InventoryServiceImpl(storage, sellerAuth, {
      now: () => '2026-11-20T12:00:00.000Z',
      newId: () => 'generated-id',
    })
    await storage.categories.put(category)
    await storage.products.put(product)
    await storage.lots.put({ id: 'lot-1', productId: product.id, expiryDate: '2026-11-25', unitCostCents: 800, receivedAt: '2026-11-01T10:00:00.000Z' })
    await storage.stockMovements.add({ id: 'move-1', productId: product.id, lotId: 'lot-1', occurredAt: '2026-11-01T10:00:00.000Z', userId: 'owner-1', type: 'receipt', quantity: 5 })

    await expect(service.listExpiringLots('2026-11-20', 'seller')).resolves.toMatchObject([
      { lotId: 'lot-1', unitCostCents: null },
    ])
  })
})
