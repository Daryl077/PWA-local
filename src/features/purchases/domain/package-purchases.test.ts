// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AuthService } from '../../../contracts/services'
import { BackupServiceImpl } from '../../backup'
import { InventoryServiceImpl } from '../../inventory'
import type { SqliteStorage } from '../../../storage/sqlite/sqlite-storage'
import { createTestSqliteStorage } from '../../../storage/sqlite/testing'
import { PurchasesServiceImpl } from './purchases-service'

const OWNER_ID = 'owner-user-id'
const NOW = '2026-11-01T10:00:00.000Z'
const EXPIRY = '2027-12-31'

function createOwnerAuth(): AuthService {
  const user = { id: OWNER_ID, name: 'Dueño', role: 'owner' as const, active: true }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {},
    lock: () => {},
    can: () => true,
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

function createBackupAuth(): AuthService {
  return { ...createOwnerAuth(), currentUser: () => null }
}

describe('compra por paquete (RF-COM-08, R-16)', () => {
  let storage: SqliteStorage
  let extraStorages: SqliteStorage[]
  let inventory: InventoryServiceImpl
  let service: PurchasesServiceImpl
  let productId: string
  let presentationId: string
  let supplierId: string

  beforeEach(async () => {
    storage = await createTestSqliteStorage()
    extraStorages = []
    await storage.repositories.users.put({
      id: OWNER_ID,
      name: 'Dueño',
      role: 'owner',
      active: true,
      passwordHash: 'hash',
    })
    const auth = createOwnerAuth()
    inventory = new InventoryServiceImpl(storage, auth, {
      now: () => NOW,
      newId: (() => {
        let count = 0
        return () => `inv-id-${++count}`
      })(),
    })
    service = new PurchasesServiceImpl(storage, auth, inventory, {
      now: () => NOW,
      newId: (() => {
        let count = 0
        return () => `purchase-id-${++count}`
      })(),
    })

    const category = await inventory.createCategory({ name: 'Cervezas', expiryAlertDays: 30 })
    if (!category.ok) throw new Error('No se pudo crear la categoría')
    const product = await inventory.createProduct({
      name: 'Paceña 620ml',
      categoryId: category.value.id,
      priceCents: 1500,
      costCents: 1000,
      minStock: 0,
      isFavorite: false,
      active: true,
    })
    if (!product.ok) throw new Error('No se pudo crear el producto')
    productId = product.value.id

    const presentation = await inventory.createPresentation({
      productId,
      name: 'Caja x12',
      unitsPerPresentation: 12,
      priceCents: 14400,
    })
    if (!presentation.ok) throw new Error('No se pudo crear la presentación')
    presentationId = presentation.value.id

    const supplier = await service.createSupplier({
      name: 'Distribuidora',
      phone: '70000000',
      orderChannel: 'WhatsApp',
    })
    if (!supplier.ok) throw new Error('No se pudo crear el proveedor')
    supplierId = supplier.value.id
  })

  afterEach(async () => {
    await Promise.all(extraStorages.map((extra) => extra.close()))
    await storage.close()
  })

  async function newStorage(): Promise<SqliteStorage> {
    const created = await createTestSqliteStorage()
    extraStorages.push(created)
    return created
  }

  it('5 cajas x12 a Bs 120 ingresan 60 unidades a Bs 10 y un total de Bs 600', async () => {
    const result = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity: 5,
          packagePriceCents: 12000,
          expiryDate: EXPIRY,
        },
      ],
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toMatchObject({
      totalCents: 60000,
      paidCents: 60000,
      lines: [
        {
          productId,
          quantity: 60,
          unitCostCents: 1000,
          lineTotalCents: 60000,
          presentationId,
          presentationName: 'Caja x12',
          packageQuantity: 5,
          unitsPerPresentation: 12,
          expiryDate: EXPIRY,
        },
      ],
    })

    const line = result.value.lines[0]
    if (!line) throw new Error('Falta la línea')
    await expect(storage.repositories.lots.get(line.lotId)).resolves.toMatchObject({
      productId,
      unitCostCents: 1000,
      expiryDate: EXPIRY,
    })
    await expect(inventory.getStock(productId, '2026-11-01')).resolves.toBe(60)
  })

  it('conserva el total exacto del paquete aunque el costo unitario se redondee', async () => {
    const result = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity: 5,
          packagePriceCents: 10000,
          expiryDate: EXPIRY,
        },
      ],
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.totalCents).toBe(50000)
    expect(result.value.lines[0]).toMatchObject({
      quantity: 60,
      unitCostCents: 833,
      lineTotalCents: 50000,
    })
  })

  it('permite mezclar líneas por unidad y por paquete', async () => {
    const result = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        { productId, quantity: 3, unitCostCents: 500, expiryDate: EXPIRY },
        {
          productId,
          presentationId,
          packageQuantity: 5,
          packagePriceCents: 12000,
          expiryDate: EXPIRY,
        },
      ],
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.totalCents).toBe(61500)
    expect(result.value.lines.map((line) => line.lineTotalCents)).toEqual([1500, 60000])
    await expect(inventory.getStock(productId, '2026-11-01')).resolves.toBe(63)
  })

  it('a crédito, el saldo usa el total exacto y se cancela con el abono correcto', async () => {
    const purchase = await service.registerPurchase({
      supplierId,
      paymentTerm: 'credit',
      dueDate: '2027-01-10',
      initialPaidCents: 20000,
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity: 5,
          packagePriceCents: 10000,
          expiryDate: EXPIRY,
        },
      ],
    })
    expect(purchase.ok).toBe(true)
    if (!purchase.ok) return
    expect(purchase.value.totalCents - purchase.value.paidCents).toBe(30000)

    const payment = await service.registerSupplierPayment({
      purchaseId: purchase.value.id,
      amountCents: 30000,
      userId: OWNER_ID,
    })
    expect(payment.ok).toBe(true)
    await expect(storage.repositories.purchases.get(purchase.value.id)).resolves.toMatchObject({
      totalCents: 50000,
      paidCents: 50000,
    })
  })

  it('rechaza una presentación de otro producto', async () => {
    const category = await inventory.listCategories()
    const other = await inventory.createProduct({
      name: 'Otra cerveza',
      categoryId: category[0]!.id,
      priceCents: 1000,
      costCents: 500,
      minStock: 0,
      isFavorite: false,
      active: true,
    })
    if (!other.ok) throw new Error('No se pudo crear el otro producto')

    const result = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        {
          productId: other.value.id,
          presentationId,
          packageQuantity: 1,
          packagePriceCents: 12000,
          expiryDate: EXPIRY,
        },
      ],
    })

    expect(result).toMatchObject({
      ok: false,
      error: { code: 'PURCHASE_PRESENTATION_PRODUCT_MISMATCH' },
    })
  })

  it('rechaza una presentación inactiva', async () => {
    const deactivated = await inventory.updatePresentation({ id: presentationId, active: false })
    expect(deactivated.ok).toBe(true)

    const result = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity: 1,
          packagePriceCents: 12000,
          expiryDate: EXPIRY,
        },
      ],
    })

    expect(result).toMatchObject({ ok: false, error: { code: 'PURCHASE_PRESENTATION_INACTIVE' } })
  })

  it.each([
    ['paquetes en cero', 0, 12000],
    ['paquetes decimales', 1.5, 12000],
    ['precio negativo', 1, -1],
  ])('rechaza %s', async (_name, packageQuantity, packagePriceCents) => {
    const result = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity,
          packagePriceCents,
          expiryDate: EXPIRY,
        },
      ],
    })

    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
  })

  it('rechaza paquetes por unidades que pasan del entero seguro', async () => {
    const result = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity: Number.MAX_SAFE_INTEGER,
          packagePriceCents: 2,
          expiryDate: EXPIRY,
        },
      ],
    })

    expect(result).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
  })

  it('editar el costo de un lote con redondeo ajusta la línea y la deuda por diferencia', async () => {
    const purchase = await service.registerPurchase({
      supplierId,
      paymentTerm: 'credit',
      dueDate: '2027-01-10',
      initialPaidCents: 20000,
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity: 5,
          packagePriceCents: 10000,
          expiryDate: EXPIRY,
        },
      ],
    })
    expect(purchase.ok).toBe(true)
    if (!purchase.ok) return
    const line = purchase.value.lines[0]
    if (!line) throw new Error('Falta la línea')

    const edited = await inventory.editLot({
      lotId: line.lotId,
      unitCostCents: 1000,
      expiryDate: EXPIRY,
    })

    expect(edited.ok).toBe(true)
    await expect(storage.repositories.purchases.get(purchase.value.id)).resolves.toMatchObject({
      totalCents: 60020,
      paidCents: 20000,
      lines: [{ unitCostCents: 1000, lineTotalCents: 60020 }],
    })
  })

  it('exporta e importa una compra por paquete sin perder el precio exacto', async () => {
    const purchase = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [
        {
          productId,
          presentationId,
          packageQuantity: 5,
          packagePriceCents: 10000,
          expiryDate: EXPIRY,
        },
      ],
    })
    expect(purchase.ok).toBe(true)
    if (!purchase.ok) return

    const sourceBackup = new BackupServiceImpl(storage, createBackupAuth())
    const json = await (await sourceBackup.exportBackup()).text()
    const payload = JSON.parse(json) as {
      purchases: Array<{ lines: Array<Record<string, unknown>> }>
    }
    expect(payload.purchases[0]?.lines[0]).toMatchObject({
      lineTotalCents: 50000,
      presentationId,
      presentationName: 'Caja x12',
      packageQuantity: 5,
      unitsPerPresentation: 12,
    })

    const target = await newStorage()
    const targetBackup = new BackupServiceImpl(target, createBackupAuth())
    const imported = await targetBackup.importBackup(
      new File([json], 'respaldo.json', { type: 'application/json' }),
    )
    expect(imported.ok).toBe(true)

    await expect(target.repositories.purchases.get(purchase.value.id)).resolves.toMatchObject({
      totalCents: 50000,
      lines: [
        {
          quantity: 60,
          unitCostCents: 833,
          lineTotalCents: 50000,
          packageQuantity: 5,
          unitsPerPresentation: 12,
        },
      ],
    })
  })

  it('importa un respaldo viejo sin lineTotalCents y lo completa con quantity × unitCostCents', async () => {
    const purchase = await service.registerPurchase({
      supplierId,
      paymentTerm: 'cash',
      userId: OWNER_ID,
      lines: [{ productId, quantity: 3, unitCostCents: 500, expiryDate: EXPIRY }],
    })
    expect(purchase.ok).toBe(true)
    if (!purchase.ok) return

    const sourceBackup = new BackupServiceImpl(storage, createBackupAuth())
    const json = await (await sourceBackup.exportBackup()).text()
    const payload = JSON.parse(json) as {
      purchases: Array<{ lines: Array<Record<string, unknown>> }>
    }
    for (const savedPurchase of payload.purchases) {
      for (const line of savedPurchase.lines) delete line.lineTotalCents
    }

    const target = await newStorage()
    const targetBackup = new BackupServiceImpl(target, createBackupAuth())
    const imported = await targetBackup.importBackup(
      new File([JSON.stringify(payload)], 'respaldo-viejo.json', { type: 'application/json' }),
    )

    expect(imported.ok).toBe(true)
    await expect(target.repositories.purchases.get(purchase.value.id)).resolves.toMatchObject({
      totalCents: 1500,
      lines: [{ quantity: 3, unitCostCents: 500, lineTotalCents: 1500 }],
    })
  })
})
