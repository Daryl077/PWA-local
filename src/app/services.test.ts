// @vitest-environment jsdom
// jsdom no trae crypto.subtle; se usa el Web Crypto de Node para PBKDF2.
import 'fake-indexeddb/auto'
import { webcrypto } from 'node:crypto'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Product } from '../contracts/entities'
import { AuthServiceImpl, hashPassword } from '../features/auth'
import { BackupServiceImpl } from '../features/backup'
import { CashServiceImpl } from '../features/cash'
import { InventoryServiceImpl } from '../features/inventory'
import { PurchasesServiceImpl } from '../features/purchases'
import { ReportsServiceImpl } from '../features/reports'
import { CustomersServiceImpl, SalesServiceImpl } from '../features/sales'
import { StorageImpl } from '../storage/storage'
import { createAppServices } from './services'

const TODAY = '2026-12-06'
const SELLER_PASSWORD = 'clave-vendedor'

beforeAll(() => {
  vi.stubGlobal('crypto', webcrypto)
})

let storage: StorageImpl
let auth: AuthServiceImpl

beforeEach(async () => {
  storage = new StorageImpl()
  await storage.db.open()

  await Promise.all([
    storage.db.users.clear(),
    storage.db.categories.clear(),
    storage.db.products.clear(),
    storage.db.lots.clear(),
    storage.db.stockMovements.clear(),
    storage.db.sales.clear(),
    storage.db.cashSessions.clear(),
    storage.db.cashExpenses.clear(),
    storage.db.settings.clear(),
    storage.db.suppliers.clear(),
    storage.db.purchases.clear(),
    storage.db.supplierPayments.clear(),
    storage.db.customers.clear(),
    storage.db.customerPayments.clear(),
  ])

  auth = new AuthServiceImpl(storage)
})

afterEach(() => {
  storage.db.close()
})

async function loginAsSeller(): Promise<void> {
  await storage.repositories.users.put({
    id: globalThis.crypto.randomUUID(),
    name: 'Beto',
    role: 'seller',
    active: true,
    passwordHash: await hashPassword(SELLER_PASSWORD),
  })

  const result = await auth.login('Beto', SELLER_PASSWORD)
  expect(result.ok).toBe(true)
}

function expectNotAuthorized(
  result: { ok: boolean; error?: { code: string } },
  code = 'NOT_AUTHORIZED',
): void {
  expect(result.ok).toBe(false)
  expect(result.error?.code).toBe(code)
}

describe('createAppServices', () => {
  it('instancia todos los servicios reales sobre el mismo Storage (T-024)', async () => {
    const services = createAppServices(storage, auth)

    expect(services.storage).toBe(storage)
    expect(services.auth).toBe(auth)
    expect(services.inventory).toBeInstanceOf(InventoryServiceImpl)
    expect(services.cash).toBeInstanceOf(CashServiceImpl)
    expect(services.sales).toBeInstanceOf(SalesServiceImpl)
    expect(services.customers).toBeInstanceOf(CustomersServiceImpl)
    expect(services.backup).toBeInstanceOf(BackupServiceImpl)
    expect(services.reports).toBeInstanceOf(ReportsServiceImpl)
    expect(services.purchases).toBeInstanceOf(PurchasesServiceImpl)
    expect(services.getToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    const product: Product = {
      id: 'prod-1',
      name: 'Cerveza Paceña 620 ml',
      categoryId: 'cat-1',
      priceCents: 1500,
      costCents: 1000,
      minStock: 12,
      isFavorite: true,
      active: true,
    }
    await storage.repositories.categories.put({
      id: 'cat-1',
      name: 'Cervezas',
      expiryAlertDays: 15,
    })
    await storage.repositories.products.put(product)

    await expect(services.inventory.listProducts()).resolves.toEqual([
      { ...product, costCents: null },
    ])
  })

  it('usa la fecha de hoy en La Paz cuando no se indica', () => {
    const services = createAppServices(storage, auth)

    expect(services.getToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('permisos de Vendedor en el dominio (RF-SEG-02)', () => {
  beforeEach(async () => {
    await loginAsSeller()
  })

  it('niega todos los reportes al Vendedor', async () => {
    const services = createAppServices(storage, auth)

    expectNotAuthorized(await services.reports.getDailyShiftSummary(TODAY))
    expectNotAuthorized(await services.reports.getProductProfits(TODAY, TODAY))
    expectNotAuthorized(await services.reports.getWasteAndExpiryReport(TODAY, TODAY, TODAY))
  })

  it('niega las escrituras de inventario al Vendedor', async () => {
    const services = createAppServices(storage, auth)

    expectNotAuthorized(
      await services.inventory.createProduct({
        name: 'Ron',
        categoryId: 'cat-1',
        priceCents: 7500,
        costCents: 5200,
        minStock: 4,
        isFavorite: false,
        active: true,
      }),
      // El catálogo usa su propio código; igual niega la acción (RF-SEG-02).
      'INVENTORY_NOT_AUTHORIZED',
    )
    expectNotAuthorized(
      await services.inventory.receiveLot({
        productId: 'prod-1',
        quantity: 6,
        expiryDate: '2027-01-01',
        unitCostCents: 1000,
        userId: 'seller-1',
      }),
    )
    expectNotAuthorized(
      await services.inventory.registerWaste({
        lotId: 'lot-1',
        quantity: 1,
        reason: 'broken',
        userId: 'seller-1',
      }),
    )
    expectNotAuthorized(
      await services.inventory.adjustStock({
        lotId: 'lot-1',
        delta: 1,
        reason: 'Conteo físico',
        userId: 'seller-1',
      }),
    )
  })

  it('niega las escrituras de compras y oculta sus listas al Vendedor', async () => {
    const services = createAppServices(storage, auth)

    expectNotAuthorized(
      await services.purchases.createSupplier({
        name: 'Distribuidora Sur',
        phone: '700-00000',
        orderChannel: 'WhatsApp',
      }),
    )
    expectNotAuthorized(
      await services.purchases.updateSupplier({ id: 'supplier-1', name: 'Otro nombre' }),
    )
    expectNotAuthorized(
      await services.purchases.registerPurchase({
        supplierId: 'supplier-1',
        paymentTerm: 'cash',
        lines: [],
        userId: 'seller-1',
      }),
    )
    expectNotAuthorized(
      await services.purchases.registerSupplierPayment({
        purchaseId: 'purchase-1',
        amountCents: 1000,
        userId: 'seller-1',
      }),
    )

    await expect(services.purchases.listSuppliers()).resolves.toEqual([])
    await expect(services.purchases.listPurchases()).resolves.toEqual([])
    await expect(services.purchases.listSupplierPayments()).resolves.toEqual([])
  })

  it('bloquea la gestión de vendedores para el Vendedor', async () => {
    expectNotAuthorized(await auth.createSeller('Nuevo Vendedor', 'clave-nueva'))
    await expect(auth.listSellers()).resolves.toEqual([])
    expectNotAuthorized(await auth.setSellerActive('seller-1', false))
  })

  it('niega exportar e importar el respaldo al Vendedor (P1-04)', async () => {
    const services = createAppServices(storage, auth)

    await expect(services.backup.exportBackup()).rejects.toThrow(/Dueño/)
    expectNotAuthorized(
      await services.backup.importBackup(
        new File(['{}'], 'respaldo.json', { type: 'application/json' }),
      ),
    )
  })
})

describe('ventas y sesión del Vendedor', () => {
  it('rechaza una venta con la sesión bloqueada', async () => {
    await loginAsSeller()
    const services = createAppServices(storage, auth)
    auth.lock()

    const result = await services.sales.registerSale(
      {
        id: 'sale-locked-session',
        sellerId: 'seller-1',
        lines: [{ productId: 'prod-1', quantity: 1 }],
        payment: { type: 'cash', receivedCents: 2000 },
      },
      TODAY,
    )

    expectNotAuthorized(result)
    await expect(services.sales.listSales()).resolves.toEqual([])
  })
})
