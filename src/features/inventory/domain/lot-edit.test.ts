import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { IsoDateTime } from '../../../contracts/common'
import type { AuthService } from '../../../contracts/services'
import type { Purchase, StockMovement, Supplier, UserInfo } from '../../../contracts/entities'
import type { Repositories, Storage } from '../../../contracts/storage'
import { createTestSqliteStorage } from '../../../storage/sqlite/testing'
import type { SqliteStorage } from '../../../storage/sqlite/sqlite-storage'
import { InventoryServiceImpl } from './inventory-service'

const owner: UserInfo = { id: 'owner-c1', name: 'Dueño', role: 'owner', active: true }
const seller: UserInfo = { id: 'seller-c1', name: 'Vendedor', role: 'seller', active: true }
const supplier: Supplier = {
  id: 'supplier-c1', name: 'Distribuidora', phone: '70000000', orderChannel: 'WhatsApp', notes: '', active: true,
}
const purchaseTime: IsoDateTime = '2026-12-10T10:00:00.000Z'

function createAuth(user: UserInfo, allowed: readonly string[]): AuthService {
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

function makePurchase(paymentTerm: 'cash' | 'credit', overrides: Partial<Purchase> = {}): Purchase {
  return {
    id: 'purchase-c1', supplierId: supplier.id, paymentTerm,
    ...(paymentTerm === 'credit' ? { dueDate: '2027-01-10' } : {}),
    lines: [{ productId: 'product-c1', lotId: 'lot-c1', quantity: 12, unitCostCents: 1200, lineTotalCents: 14400, expiryDate: '2027-12-31' }],
    totalCents: 14400, paidCents: paymentTerm === 'cash' ? 14400 : 5000,
    notes: '', userId: owner.id, createdAt: purchaseTime, ...overrides,
  }
}

let storage: SqliteStorage

beforeEach(async () => {
  storage = await createTestSqliteStorage()
  await storage.repositories.users.put({ ...owner, passwordHash: 'hash' })
  await storage.repositories.categories.put({ id: 'category-c1', name: 'Licores', expiryAlertDays: 30 })
  await storage.repositories.products.put({
    id: 'product-c1', name: 'Producto de prueba', categoryId: 'category-c1', priceCents: 1800,
    costCents: 1200, minStock: 0, isFavorite: false, active: true,
  })
  await storage.repositories.suppliers.put(supplier)
  await storage.repositories.lots.put({
    id: 'lot-c1', productId: 'product-c1', expiryDate: '2027-12-31', unitCostCents: 1200, receivedAt: purchaseTime,
  })
  await storage.repositories.stockMovements.add({
    id: 'receipt-c1', productId: 'product-c1', lotId: 'lot-c1', occurredAt: purchaseTime,
    userId: owner.id, type: 'receipt', quantity: 12,
  })
})

afterEach(async () => storage.close())

async function savePurchase(purchase: Purchase): Promise<void> {
  await storage.repositories.purchases.put(purchase)
}

function service(user: UserInfo = owner, target: Storage = storage): InventoryServiceImpl {
  return new InventoryServiceImpl(target, createAuth(user, user.role === 'owner' ? ['edit_lots', 'view_costs'] : ['view_stock']))
}

describe('editar lote en SQLite (RF-INV-10)', () => {
  it('edita costo y vencimiento del lote y sincroniza la línea y el saldo de compra al contado', async () => {
    await savePurchase(makePurchase('cash'))
    const result = await service().editLot({ lotId: 'lot-c1', unitCostCents: 1000, expiryDate: '2028-01-31' })

    expect(result).toMatchObject({ ok: true, value: { unitCostCents: 1000, expiryDate: '2028-01-31' } })
    await expect(storage.repositories.purchases.get('purchase-c1')).resolves.toMatchObject({
      totalCents: 12000, paidCents: 12000, lines: [{ unitCostCents: 1000, expiryDate: '2028-01-31' }],
    })
  })

  it('al subir el costo de una compra al contado, mantiene pagado igual al nuevo total', async () => {
    await savePurchase(makePurchase('cash'))
    const result = await service().editLot({ lotId: 'lot-c1', unitCostCents: 1400, expiryDate: '2027-12-31' })

    expect(result.ok).toBe(true)
    await expect(storage.repositories.purchases.get('purchase-c1')).resolves.toMatchObject({
      totalCents: 16800, paidCents: 16800,
    })
    await expect(storage.repositories.supplierPayments.list()).resolves.toEqual([])
  })

  it('aplica la diferencia a un total histórico sin recalcular todas las líneas', async () => {
    await savePurchase(makePurchase('credit', { totalCents: 14500, paidCents: 10000 }))
    const result = await service().editLot({ lotId: 'lot-c1', unitCostCents: 1000, expiryDate: '2027-12-31' })

    expect(result.ok).toBe(true)
    await expect(storage.repositories.purchases.get('purchase-c1')).resolves.toMatchObject({ totalCents: 12100, paidCents: 10000 })
  })

  it('rechaza una compra a crédito si el total nuevo queda debajo de lo pagado', async () => {
    await savePurchase(makePurchase('credit'))
    const result = await service().editLot({ lotId: 'lot-c1', unitCostCents: 400, expiryDate: '2027-12-31' })

    expect(result).toMatchObject({ ok: false, error: { code: 'PURCHASE_TOTAL_BELOW_PAID' } })
    await expect(storage.repositories.lots.get('lot-c1')).resolves.toMatchObject({ unitCostCents: 1200 })
    await expect(storage.repositories.purchases.get('purchase-c1')).resolves.toMatchObject({ totalCents: 14400, paidCents: 5000 })
  })

  it('rechaza al Vendedor desde el caso de uso y no modifica el lote', async () => {
    const result = await service(seller).editLot({ lotId: 'lot-c1', unitCostCents: 1000, expiryDate: '2028-01-31' })

    expect(result).toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await expect(storage.repositories.lots.get('lot-c1')).resolves.toMatchObject({ unitCostCents: 1200, expiryDate: '2027-12-31' })
  })

  it('revierte el lote si falla la actualización de la compra', async () => {
    await savePurchase(makePurchase('cash'))
    const failingStorage: Storage = {
      repositories: storage.repositories,
      transaction: async <T>(work: (repositories: Repositories) => Promise<T>) =>
        storage.transaction((repositories) => work({
          ...repositories,
          purchases: { ...repositories.purchases, put: async () => { throw new Error('fallo simulado al actualizar compra') } },
        })),
      exportSnapshot: () => storage.exportSnapshot(),
      restoreSnapshot: (snapshot) => storage.restoreSnapshot(snapshot),
    }

    await expect(service(owner, failingStorage).editLot({
      lotId: 'lot-c1', unitCostCents: 1000, expiryDate: '2028-01-31',
    })).rejects.toThrow('fallo simulado al actualizar compra')
    await expect(storage.repositories.lots.get('lot-c1')).resolves.toMatchObject({ unitCostCents: 1200, expiryDate: '2027-12-31' })
    await expect(storage.repositories.purchases.get('purchase-c1')).resolves.toMatchObject({ totalCents: 14400, paidCents: 14400 })
  })

  it('calcula unidades vendidas en presentaciones y combos, excluyendo ventas por unidad', async () => {
    await storage.repositories.cashSessions.put({
      id: 'session-c1', sellerId: owner.id, openedAt: purchaseTime, openingFloatCents: 0,
    })
    await storage.repositories.presentations.put({
      id: 'presentation-c1', productId: 'product-c1', name: 'Paquete x3', unitsPerPresentation: 3, priceCents: 5000, active: true,
    })
    await storage.repositories.combos.put({
      id: 'combo-c1', name: 'Combo', priceCents: 5000, active: true, components: [{ productId: 'product-c1', quantity: 2 }],
    })
    const saleMovement: StockMovement = {
      id: 'sale-movement-c1', productId: 'product-c1', lotId: 'lot-c1', occurredAt: purchaseTime,
      userId: owner.id, type: 'sale', quantity: 3, saleId: 'sale-c1',
    }
    const comboMovement: StockMovement = { ...saleMovement, id: 'combo-movement-c1', quantity: 2 }
    const unitMovement: StockMovement = { ...saleMovement, id: 'unit-movement-c1', quantity: 7 }
    await storage.transaction(async (repositories) => {
      await repositories.stockMovements.add(saleMovement)
      await repositories.stockMovements.add(comboMovement)
      await repositories.stockMovements.add(unitMovement)
      await repositories.sales.add({
        id: 'sale-c1', cashSessionId: 'session-c1', sellerId: owner.id,
        lines: [
          { type: 'presentation', presentationId: 'presentation-c1', productId: 'product-c1', quantity: 1, unitsPerPresentation: 3, unitPriceCents: 5000, stockMovementIds: [saleMovement.id] },
          { type: 'combo', comboId: 'combo-c1', quantity: 1, unitPriceCents: 5000, components: [{ productId: 'product-c1', quantity: 2, normalUnitPriceCents: 1800 }], stockMovementIds: [comboMovement.id] },
          { type: 'product', productId: 'product-c1', lotId: 'lot-c1', quantity: 7, unitPriceCents: 1800, unitCostCents: 1200, stockMovementIds: [unitMovement.id] },
        ],
        totalCents: 22600, payment: { type: 'qr', receiptConfirmed: true }, createdAt: purchaseTime,
      })
    })

    await expect(service().getLotPresentationComboSoldUnits('lot-c1')).resolves.toBe(5)
  })
})
