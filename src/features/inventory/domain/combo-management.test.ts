import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Category, Product, Sale, StockMovement, UserInfo } from '../../../contracts/entities'
import type { Action, AuthService } from '../../../contracts/services'
import { createTestSqliteStorage } from '../../../storage/sqlite/testing'
import type { SqliteStorage } from '../../../storage/sqlite/sqlite-storage'
import { InventoryServiceImpl } from './inventory-service'

const NOW = '2026-12-10T12:00:00.000Z'
const TODAY = '2026-12-10'
const owner: UserInfo = { id: 'owner-c3', name: 'Dueño', role: 'owner', active: true }
const seller: UserInfo = { id: 'seller-c3', name: 'Vendedor', role: 'seller', active: true }
const category: Category = { id: 'category-c3', name: 'Bebidas', expiryAlertDays: 30 }
const ron: Product = {
  id: 'ron', name: 'Ron', categoryId: category.id, priceCents: 8000,
  costCents: 6000, minStock: 0, isFavorite: false, active: true,
}
const cola: Product = {
  id: 'cola', name: 'Coca-Cola 2 L', categoryId: category.id, priceCents: 1500,
  costCents: 1100, minStock: 0, isFavorite: false, active: true,
}
const hielo: Product = {
  id: 'hielo', name: 'Hielo', categoryId: category.id, priceCents: 500,
  costCents: 250, minStock: 0, isFavorite: false, active: true,
}
const fiestaComponents = [
  { productId: ron.id, quantity: 1 },
  { productId: cola.id, quantity: 1 },
  { productId: hielo.id, quantity: 1 },
]

function createAuth(user: UserInfo, allowed: readonly Action[]): AuthService {
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {},
    lock: () => {},
    can: (action) => allowed.includes(action),
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

const storages: SqliteStorage[] = []
let storage: SqliteStorage
let service: InventoryServiceImpl

beforeEach(async () => {
  storage = await createTestSqliteStorage()
  storages.push(storage)
  await storage.repositories.users.put({ ...owner, passwordHash: 'hash' })
  await storage.repositories.users.put({ ...seller, passwordHash: 'hash' })
  await storage.repositories.categories.put(category)
  for (const product of [ron, cola, hielo]) await storage.repositories.products.put(product)
  service = new InventoryServiceImpl(storage, createAuth(owner, ['manage_products']))
})

afterEach(async () => {
  for (const openStorage of storages.splice(0)) await openStorage.close()
})

async function createFiesta(priceCents = 9000) {
  const result = await service.createCombo({
    name: 'Fiesta', priceCents, components: fiestaComponents,
  })
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.error.what)
  return result.value
}

async function addComboSale(comboId: string): Promise<Sale> {
  await storage.repositories.cashSessions.put({
    id: 'cash-c3', sellerId: seller.id, openedAt: NOW, openingFloatCents: 0,
  })
  const sale: Sale = {
    id: 'sale-c3',
    cashSessionId: 'cash-c3',
    sellerId: seller.id,
    lines: [{
      type: 'combo', comboId, quantity: 1, unitPriceCents: 9000,
      components: [
        { productId: ron.id, quantity: 1, normalUnitPriceCents: 7200 },
        { productId: cola.id, quantity: 1, normalUnitPriceCents: 1350 },
        { productId: hielo.id, quantity: 1, normalUnitPriceCents: 450 },
      ],
      stockMovementIds: [],
    }],
    totalCents: 9000,
    payment: { type: 'cash', receivedCents: 10000, changeCents: 1000 },
    createdAt: NOW,
  }
  await storage.repositories.sales.add(sale)
  return sale
}

describe('edición de combos (RF-POS-07)', () => {
  it('edita nombre, precio, estado y componentes sin cambiar el id', async () => {
    const created = await createFiesta()

    const updated = await service.updateCombo({
      id: created.id,
      name: 'Fiesta grande',
      priceCents: 9500,
      active: false,
      components: [{ productId: ron.id, quantity: 2 }, { productId: cola.id, quantity: 1 }],
    })

    expect(updated).toMatchObject({
      ok: true,
      value: {
        id: created.id,
        name: 'Fiesta grande',
        priceCents: 9500,
        active: false,
        components: [{ productId: ron.id, quantity: 2 }, { productId: cola.id, quantity: 1 }],
      },
    })
    await expect(storage.repositories.combos.get(created.id)).resolves.toMatchObject({
      name: 'Fiesta grande',
      priceCents: 9500,
      active: false,
      components: [{ productId: ron.id, quantity: 2 }, { productId: cola.id, quantity: 1 }],
    })
  })

  it('quitar un componente no cambia la copia histórica de una venta ya hecha', async () => {
    const combo = await createFiesta()
    const originalSale = await addComboSale(combo.id)

    const updated = await service.updateCombo({
      id: combo.id,
      priceCents: 9900,
      components: [{ productId: ron.id, quantity: 1 }, { productId: cola.id, quantity: 1 }],
    })

    expect(updated).toMatchObject({
      ok: true,
      value: {
        priceCents: 9900,
        components: [{ productId: ron.id, quantity: 1 }, { productId: cola.id, quantity: 1 }],
      },
    })
    const [savedSale] = await storage.repositories.sales.list()
    expect(savedSale).toEqual(originalSale)
    expect(savedSale?.lines[0]).toMatchObject({
      type: 'combo',
      unitPriceCents: 9000,
      components: [
        { productId: ron.id, quantity: 1, normalUnitPriceCents: 7200 },
        { productId: cola.id, quantity: 1, normalUnitPriceCents: 1350 },
        { productId: hielo.id, quantity: 1, normalUnitPriceCents: 450 },
      ],
    })
  })

  it('rechaza un combo sin componentes y conserva los anteriores', async () => {
    const combo = await createFiesta()

    const result = await service.updateCombo({ id: combo.id, components: [] })

    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_COMBO' } })
    if (result.ok) return
    expect(result.error.why).toContain('al menos un producto')
    await expect(storage.repositories.combos.get(combo.id)).resolves.toMatchObject({
      components: fiestaComponents,
    })
  })

  it('rechaza productos repetidos, cantidades no enteras o menores que 1', async () => {
    const combo = await createFiesta()

    const duplicated = await service.updateCombo({
      id: combo.id,
      components: [{ productId: ron.id, quantity: 1 }, { productId: ron.id, quantity: 2 }],
    })
    expect(duplicated).toMatchObject({ ok: false, error: { code: 'INVALID_COMBO' } })
    if (!duplicated.ok) expect(duplicated.error.why).toContain('una sola vez')

    for (const quantity of [0, 1.5]) {
      const result = await service.updateCombo({
        id: combo.id,
        components: [{ productId: ron.id, quantity }],
      })
      expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_COMBO' } })
      if (!result.ok) expect(result.error.why).toMatch(/entero|mayor que cero/)
    }
  })

  it('exige un precio mayor que cero al crear y al editar', async () => {
    const created = await service.createCombo({
      name: 'Gratis', priceCents: 0, components: fiestaComponents,
    })
    expect(created).toMatchObject({ ok: false, error: { code: 'INVALID_COMBO' } })
    if (!created.ok) expect(created.error.why).toContain('mayor que cero')

    const combo = await createFiesta()
    const updated = await service.updateCombo({ id: combo.id, priceCents: 0 })
    expect(updated).toMatchObject({ ok: false, error: { code: 'INVALID_COMBO' } })
    if (!updated.ok) expect(updated.error.why).toContain('mayor que cero')
    await expect(storage.repositories.combos.get(combo.id)).resolves.toMatchObject({ priceCents: 9000 })
  })
})

describe('eliminación de combos (RF-POS-07)', () => {
  it('elimina un combo que nunca se vendió', async () => {
    const combo = await createFiesta()

    const result = await service.deleteCombo(combo.id)

    expect(result).toEqual({ ok: true, value: undefined })
    await expect(storage.repositories.combos.get(combo.id)).resolves.toBeUndefined()
    await expect(service.listCombos()).resolves.toEqual([])
  })

  it('no elimina un combo con ventas y deja intactos ventas, stock y movimientos', async () => {
    const combo = await createFiesta()
    await storage.repositories.lots.put({
      id: 'lot-c3', productId: ron.id, expiryDate: '2027-12-31',
      unitCostCents: 6000, receivedAt: NOW,
    })
    const adjustment: StockMovement = {
      id: 'movement-c3', productId: ron.id, lotId: 'lot-c3', occurredAt: NOW,
      userId: owner.id, type: 'adjustment', delta: -1, reason: 'Conteo inicial',
    }
    await storage.repositories.stockMovements.add(adjustment)
    const sale = await addComboSale(combo.id)

    const stockBefore = await service.getStock(ron.id, TODAY)
    const movementsBefore = await storage.repositories.stockMovements.list()

    const result = await service.deleteCombo(combo.id)

    expect(result).toMatchObject({ ok: false, error: { code: 'COMBO_ALREADY_SOLD' } })
    if (result.ok) return
    expect(result.error.what).toBe('No se puede eliminar porque ya se vendió.')
    expect(result.error.how).toBe('Desactívalo para que no aparezca en Vender.')
    await expect(storage.repositories.combos.get(combo.id)).resolves.toBeDefined()
    await expect(storage.repositories.sales.list()).resolves.toEqual([sale])
    await expect(storage.repositories.stockMovements.list()).resolves.toEqual(movementsBefore)
    await expect(service.getStock(ron.id, TODAY)).resolves.toBe(stockBefore)
  })

  it('deja desactivar y reactivar un combo con ventas, y deja de estar disponible mientras está inactivo', async () => {
    const combo = await createFiesta()
    await addComboSale(combo.id)

    const deactivated = await service.updateCombo({ id: combo.id, active: false })
    expect(deactivated).toMatchObject({ ok: true, value: { active: false } })
    await expect(service.getComboAvailability(combo.id, TODAY)).resolves.toMatchObject({
      ok: true, value: { availableQuantity: 0 },
    })
    await expect(service.listCombos()).resolves.toMatchObject([{ id: combo.id, active: false }])

    const reactivated = await service.updateCombo({ id: combo.id, active: true })
    expect(reactivated).toMatchObject({ ok: true, value: { active: true } })
  })

  it('rechaza al Vendedor crear, editar o eliminar combos', async () => {
    const combo = await createFiesta()
    const sellerService = new InventoryServiceImpl(storage, createAuth(seller, []))

    await expect(sellerService.createCombo({
      name: 'Otro', priceCents: 1000, components: fiestaComponents,
    })).resolves.toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await expect(sellerService.updateCombo({ id: combo.id, active: false }))
      .resolves.toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await expect(sellerService.deleteCombo(combo.id))
      .resolves.toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })

    await expect(storage.repositories.combos.get(combo.id)).resolves.toMatchObject({ active: true })
  })

  it('devuelve el mismo mensaje si el borrado falla por la clave foránea de ventas', async () => {
    const combo = await createFiesta()
    const sale = await addComboSale(combo.id)
    // La precomprobación ve una lista vacía; el borrado real de SQLite choca con la FK.
    const realTransaction = storage.transaction.bind(storage)
    vi.spyOn(storage, 'transaction').mockImplementation((work) => realTransaction((repos) => work({
      ...repos,
      sales: { ...repos.sales, list: async () => [] },
    })))

    const result = await service.deleteCombo(combo.id)

    expect(result).toMatchObject({ ok: false, error: { code: 'COMBO_ALREADY_SOLD' } })
    if (result.ok) return
    expect(result.error.what).toBe('No se puede eliminar porque ya se vendió.')
    expect(result.error.how).toBe('Desactívalo para que no aparezca en Vender.')
    await expect(storage.repositories.sales.list()).resolves.toEqual([sale])
  })
})
