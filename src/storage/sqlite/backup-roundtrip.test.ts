// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import type { AuthService } from '../../contracts/services'
import { AuthServiceImpl, createOwner } from '../../features/auth'
import { BackupServiceImpl } from '../../features/backup'
import { CashServiceImpl } from '../../features/cash'
import { InventoryServiceImpl } from '../../features/inventory'
import { PurchasesServiceImpl } from '../../features/purchases'
import { SalesServiceImpl } from '../../features/sales'
import { decodeImageBase64, encodeImageBase64 } from './image-bytes'
import { applyMigrations, readUserVersion } from './migrations'
import { MemoryDriver } from './memory-driver'
import { SqliteStorage } from './sqlite-storage'

const TODAY = '2026-12-10'
const NOW = '2026-12-10T15:00:00.000Z'
const OWNER_PASSWORD = 'clave-dueno-segura'
const SELLER_PASSWORD = 'clave-vendedor-segura'
const TARGET_OWNER_PASSWORD = 'clave-otro-celular'
const IMAGE_BYTES = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 255, 217])

const drivers: MemoryDriver[] = []

function createImportAuthForEmptyDevice(): AuthService {
  return {
    currentUser: () => null,
    can: () => true,
    logout: () => {},
    login: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    lock: () => {},
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

async function openDeviceContext() {
  const driver = await MemoryDriver.open()
  drivers.push(driver)
  await applyMigrations(driver)
  const storage = new SqliteStorage(driver)
  const auth = new AuthServiceImpl(storage)
  const inventory = new InventoryServiceImpl(storage, auth, { now: () => NOW })
  const cash = new CashServiceImpl(storage, auth, { now: () => NOW })
  const sales = new SalesServiceImpl(storage, inventory, cash, auth, { now: () => NOW })
  const purchases = new PurchasesServiceImpl(storage, auth, inventory, { now: () => NOW })
  const backup = new BackupServiceImpl(storage, auth)

  return { driver, storage, auth, inventory, cash, sales, purchases, backup }
}

function expectOk<T>(result: { ok: true; value: T } | { ok: false; error: { what: string; why: string } }): T {
  if (!result.ok) {
    throw new Error(`${result.error.what} ${result.error.why}`)
  }
  return result.value
}

async function seedRealOperationalScenario(options: { withProductImage: boolean }) {
  const source = await openDeviceContext()
  const schemaVersion = await readUserVersion(source.driver)
  expect(schemaVersion).toBe(4)

  const owner = expectOk(await createOwner(source.storage, { name: 'Ana', password: OWNER_PASSWORD }))
  expectOk(await source.auth.login('Ana', OWNER_PASSWORD))
  const seller = expectOk(await source.auth.createSeller('Beto', SELLER_PASSWORD))

  const category = expectOk(await source.inventory.createCategory({ name: 'Bebidas', expiryAlertDays: 30 }))
  const beer = expectOk(
    await source.inventory.createProduct({
      name: 'Paceña',
      categoryId: category.id,
      priceCents: 1400,
      costCents: 900,
      minStock: 2,
      isFavorite: true,
      active: true,
    }),
  )
  const soda = expectOk(
    await source.inventory.createProduct({
      name: 'Coca-Cola',
      categoryId: category.id,
      priceCents: 1200,
      costCents: 800,
      minStock: 2,
      isFavorite: false,
      active: true,
    }),
  )

  // Presentación para venta por caja y compra por paquete con redondeo (100 / 3 = 33 ctvs/u, total 100)
  const boxPresentation = expectOk(
    await source.inventory.createPresentation({
      productId: beer.id,
      name: 'Caja x12',
      unitsPerPresentation: 12,
      priceCents: 15000,
    }),
  )
  const pack3Presentation = expectOk(
    await source.inventory.createPresentation({
      productId: soda.id,
      name: 'Pack x3',
      unitsPerPresentation: 3,
      priceCents: 3400,
    }),
  )

  if (options.withProductImage) {
    expectOk(
      await source.inventory.saveProductImage({
        productId: beer.id,
        dataBase64: encodeImageBase64(IMAGE_BYTES),
      }),
    )
  }

  const supplier = expectOk(
    await source.purchases.createSupplier({
      name: 'Distribuidora Central',
      phone: '70012345',
      orderChannel: 'WhatsApp',
    }),
  )

  // Compra por unidad (crédito con abono inicial) + compra por paquete con redondeo
  const creditPurchase = expectOk(
    await source.purchases.registerPurchase({
      id: globalThis.crypto.randomUUID(),
      supplierId: supplier.id,
      paymentTerm: 'credit',
      dueDate: '2027-01-15',
      initialPaidCents: 500,
      userId: owner.id,
      lines: [
        {
          productId: beer.id,
          quantity: 12,
          unitCostCents: 900,
          expiryDate: '2027-06-01',
        },
        {
          productId: soda.id,
          presentationId: pack3Presentation.id,
          packageQuantity: 1,
          packagePriceCents: 100,
          expiryDate: '2027-06-15',
        },
      ],
    }),
  )

  expectOk(
    await source.purchases.registerSupplierPayment({
      id: globalThis.crypto.randomUUID(),
      purchaseId: creditPurchase.id,
      amountCents: 300,
      note: 'Segundo abono',
      userId: owner.id,
    }),
  )

  // Editar el lote de cerveza con editLot
  const beerLotId = creditPurchase.lines[0]!.lotId
  expectOk(
    await source.inventory.editLot({
      lotId: beerLotId,
      unitCostCents: 950,
      expiryDate: '2027-07-01',
    }),
  )

  // Combo con ventas
  const combo = expectOk(
    await source.inventory.createCombo({
      name: 'Combo Fiesta',
      priceCents: 2400,
      components: [
        { productId: beer.id, quantity: 1 },
        { productId: soda.id, quantity: 1 },
      ],
    }),
  )

  // Caja cerrada del vendedor (venta por caja + gasto + cierre)
  source.auth.logout()
  expectOk(await source.auth.login(seller.name, SELLER_PASSWORD))
  const closedSession = expectOk(await source.cash.openSession(seller.id, 10000))
  expectOk(
    await source.sales.registerSale(
      {
        id: globalThis.crypto.randomUUID(),
        sellerId: seller.id,
        lines: [{ type: 'presentation', presentationId: boxPresentation.id, quantity: 1 }],
        payment: { type: 'cash', receivedCents: 20000 },
      },
      TODAY,
    ),
  )
  expectOk(
    await source.cash.addExpense({
      cashSessionId: closedSession.id,
      amountCents: 500,
      description: 'Hielo extra',
    }),
  )
  expectOk(
    await source.cash.closeSession({
      cashSessionId: closedSession.id,
      countedCents: 24500,
    }),
  )

  // Caja abierta del dueño con venta de combo
  source.auth.logout()
  expectOk(await source.auth.login('Ana', OWNER_PASSWORD))
  await source.purchases.registerPurchase({
    id: globalThis.crypto.randomUUID(),
    supplierId: supplier.id,
    paymentTerm: 'cash',
    userId: owner.id,
    lines: [
      {
        productId: beer.id,
        quantity: 6,
        unitCostCents: 950,
        expiryDate: '2027-08-01',
      },
    ],
  })
  const openSession = expectOk(await source.cash.openSession(owner.id, 5000))
  expectOk(
    await source.sales.registerSale(
      {
        id: globalThis.crypto.randomUUID(),
        sellerId: owner.id,
        lines: [{ type: 'combo', comboId: combo.id, quantity: 1 }],
        payment: { type: 'qr', receiptConfirmed: true },
      },
      TODAY,
    ),
  )
  await source.storage.repositories.settings.put({ id: 'auto-lock-minutes', value: 5 })

  return { source, beer, openSession }
}

afterEach(async () => {
  await Promise.all(drivers.splice(0).map((driver) => driver.close()))
})

describe('ida y vuelta real de respaldo con SqliteStorage y MemoryDriver (RNF-PLA-06)', () => {
  it('exporta e importa en almacenamiento vacío todas las entidades incluyendo saveProductImage', async () => {
    const { source, beer } = await seedRealOperationalScenario({ withProductImage: true })
    const sourceImage = await source.inventory.getProductImage(beer.id)
    expect(sourceImage).not.toBeNull()

    const blob = await source.backup.exportBackup()
    const json = await blob.text()
    const parsed = JSON.parse(json) as {
      products: Array<{ id: string }>
      productImages: Array<{ id: string; productId: string }>
    }

    expect(parsed.productImages).toHaveLength(1)
    expect(parsed.productImages[0]!.id).toBe(beer.id)
    expect(parsed.products.some((product) => product.id === beer.id)).toBe(true)

    const target = await openDeviceContext()
    const emptyDeviceBackup = new BackupServiceImpl(target.storage, createImportAuthForEmptyDevice())
    const imported = await emptyDeviceBackup.importBackup(
      new File([json], 'respaldo-completo.json', { type: 'application/json' }),
    )

    expect(imported.ok).toBe(true)

    const restoredImage = await target.inventory.getProductImage(beer.id)
    expect(restoredImage).not.toBeNull()
    expect(restoredImage?.id).toBe(beer.id)
    expect(restoredImage?.productId).toBe(beer.id)
    expect(restoredImage?.mimeType).toBe('image/jpeg')
    expect(restoredImage?.dataBase64).toBe(sourceImage?.dataBase64)
    expect(decodeImageBase64(restoredImage!.dataBase64)).toEqual(IMAGE_BYTES)

    await expect(target.storage.repositories.users.list()).resolves.toHaveLength(2)
    await expect(target.storage.repositories.products.list()).resolves.toHaveLength(2)
    await expect(target.storage.repositories.presentations.list()).resolves.toHaveLength(2)
    await expect(target.storage.repositories.combos.list()).resolves.toHaveLength(1)
    await expect(target.storage.repositories.purchases.list()).resolves.toHaveLength(2)
    await expect(target.storage.repositories.sales.list()).resolves.toHaveLength(2)
    await expect(target.storage.repositories.cashSessions.list()).resolves.toHaveLength(2)
  }, 30_000)

  it('exporta e importa en otro dispositivo con dueño existente conservando la imagen del producto', async () => {
    const { source, beer } = await seedRealOperationalScenario({ withProductImage: true })
    const blob = await source.backup.exportBackup()
    const json = await blob.text()

    const target = await openDeviceContext()
    expectOk(await createOwner(target.storage, { name: 'Ana', password: TARGET_OWNER_PASSWORD }))
    expectOk(await target.auth.login('Ana', TARGET_OWNER_PASSWORD))

    const imported = await target.backup.importBackup(
      new File([json], 'respaldo-otro-celular.json', { type: 'application/json' }),
    )

    expect(imported.ok).toBe(true)
    expectOk(await target.auth.login('Ana', TARGET_OWNER_PASSWORD))

    const restoredImage = await target.inventory.getProductImage(beer.id)
    expect(restoredImage?.mimeType).toBe('image/jpeg')
    expect(decodeImageBase64(restoredImage!.dataBase64)).toEqual(IMAGE_BYTES)
  }, 30_000)
})
