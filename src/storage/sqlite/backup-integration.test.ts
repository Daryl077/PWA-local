// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthService } from '../../contracts/services'
import { BackupServiceImpl } from '../../features/backup'
import { applyMigrations } from './migrations'
import type { SqlDriver, SqlExecutor, SqlRow, SqlValue } from './driver'
import { MemoryDriver } from './memory-driver'
import { encodeImageBase64 } from './image-bytes'
import { SqliteStorage } from './sqlite-storage'

type TestContext = { driver: MemoryDriver; storage: SqliteStorage; backup: BackupServiceImpl }
const drivers: MemoryDriver[] = []

async function createContext(): Promise<TestContext> {
  const driver = await MemoryDriver.open()
  drivers.push(driver)
  await applyMigrations(driver)
  const storage = new SqliteStorage(driver)
  return { driver, storage, backup: new BackupServiceImpl(storage, createBackupAuth()) }
}

function createBackupAuth(): AuthService {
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

afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(drivers.splice(0).map((driver) => driver.close()))
})

describe('respaldo real sobre SqliteStorage y MemoryDriver (RNF-PLA-06)', () => {
  it('mantiene ORDER BY por id en listas y por índice en filas hijas', async () => {
    const context = await createContext()
    await context.storage.transaction(async (repos) => {
      const user = { id: 'order-user', name: 'Dueño', role: 'owner' as const, active: true, passwordHash: 'hash' }
      const categoryZ = { id: 'category-z', name: 'Z', expiryAlertDays: 0 }
      const categoryA = { id: 'category-a', name: 'A', expiryAlertDays: 0 }
      const productZ = { id: 'product-z', name: 'Z', categoryId: categoryZ.id, priceCents: 0, costCents: 0, minStock: 0, isFavorite: false, active: true }
      const productA = { ...productZ, id: 'product-a', name: 'A', categoryId: categoryA.id }
      const lotZ = { id: 'lot-z', productId: productZ.id, expiryDate: '2027-01-01', unitCostCents: 0, receivedAt: '2026-12-10T10:00:00.000Z' }
      const lotA = { ...lotZ, id: 'lot-a', productId: productA.id }
      const session = { id: 'order-session', sellerId: user.id, openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 0 }
      const supplier = { id: 'order-supplier', name: 'Proveedor', phone: '', orderChannel: '', notes: '', active: true }
      await repos.users.put(user)
      await repos.categories.put(categoryZ); await repos.categories.put(categoryA)
      await repos.products.put(productZ); await repos.products.put(productA)
      await repos.lots.put(lotZ); await repos.lots.put(lotA)
      await repos.cashSessions.put(session); await repos.suppliers.put(supplier)
      await repos.stockMovements.add({ id: 'movement-z', productId: productZ.id, lotId: lotZ.id, occurredAt: lotZ.receivedAt, userId: user.id, type: 'receipt', quantity: 1 })
      await repos.stockMovements.add({ id: 'movement-a', productId: productA.id, lotId: lotA.id, occurredAt: lotA.receivedAt, userId: user.id, type: 'receipt', quantity: 1 })
      await repos.combos.put({ id: 'combo-z', name: 'Z', priceCents: 0, active: true, components: [{ productId: productZ.id, quantity: 1 }, { productId: productA.id, quantity: 2 }] })
      await repos.combos.put({ id: 'combo-a', name: 'A', priceCents: 0, active: true, components: [{ productId: productA.id, quantity: 2 }, { productId: productZ.id, quantity: 1 }] })
      const purchase = (id: string) => ({ id, supplierId: supplier.id, paymentTerm: 'cash' as const, lines: [{ productId: productZ.id, lotId: lotZ.id, quantity: 1, unitCostCents: 0, lineTotalCents: 0, expiryDate: lotZ.expiryDate }, { productId: productA.id, lotId: lotA.id, quantity: 1, unitCostCents: 0, lineTotalCents: 0, expiryDate: lotA.expiryDate }], totalCents: 0, paidCents: 0, notes: '', userId: user.id, createdAt: '2026-12-10T10:00:00.000Z' })
      await repos.purchases.put(purchase('purchase-z')); await repos.purchases.put(purchase('purchase-a'))
      const sale = (id: string) => ({ id, cashSessionId: session.id, sellerId: user.id, lines: [{ type: 'product' as const, productId: productZ.id, lotId: lotZ.id, quantity: 1, unitPriceCents: 0, unitCostCents: 0, stockMovementIds: [] }, { type: 'product' as const, productId: productA.id, lotId: lotA.id, quantity: 1, unitPriceCents: 0, unitCostCents: 0, stockMovementIds: [] }], totalCents: 0, payment: { type: 'qr' as const, receiptConfirmed: true as const }, createdAt: '2026-12-10T11:00:00.000Z' })
      await repos.sales.add(sale('sale-z')); await repos.sales.add(sale('sale-a'))
    })

    await expect(context.storage.repositories.categories.list()).resolves.toEqual([
      expect.objectContaining({ id: 'category-a' }), expect.objectContaining({ id: 'category-z' }),
    ])
    await expect(context.storage.repositories.stockMovements.list()).resolves.toEqual([
      expect.objectContaining({ id: 'movement-a' }), expect.objectContaining({ id: 'movement-z' }),
    ])
    const combos = await context.storage.repositories.combos.list()
    expect(combos.map(({ id }) => id)).toEqual(['combo-a', 'combo-z'])
    expect(combos[1]?.components.map(({ productId }) => productId)).toEqual(['product-z', 'product-a'])
    const purchases = await context.storage.repositories.purchases.list()
    expect(purchases.map(({ id }) => id)).toEqual(['purchase-a', 'purchase-z'])
    expect(purchases[0]?.lines.map(({ productId }) => productId)).toEqual(['product-z', 'product-a'])
    const sales = await context.storage.repositories.sales.list()
    expect(sales.map(({ id }) => id)).toEqual(['sale-a', 'sale-z'])
    expect(sales[0]?.lines.map((line) => line.type === 'combo' ? line.comboId : line.productId)).toEqual(['product-z', 'product-a'])
  })

  it('exporta, valida con Zod, restaura y vuelve a exportar el mismo JSON', async () => {
    const source = await createContext()
    const target = await createContext()
    await seedCompleteBackupData(source.storage)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'))

    const firstBackup = await source.backup.exportBackup()
    const json = await firstBackup.text()
    const imported = await target.backup.importBackup(new File([json], 'respaldo.json', { type: 'application/json' }))

    expect(imported.ok).toBe(true)
    await expect((await target.backup.exportBackup()).text()).resolves.toBe(json)
    const payload = JSON.parse(json) as Record<string, unknown>
    expect(payload.presentations).toHaveLength(1)
    expect(payload.combos).toHaveLength(1)
    expect(payload.productImages).toHaveLength(1)
    expect(payload.cashSessions).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'backup-open-session' }),
      expect.objectContaining({ id: 'backup-closed-session', closedAt: '2026-12-10T19:00:00.000Z' }),
    ]))
    expect(payload.purchases).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'backup-cash-purchase', paymentTerm: 'cash' }),
      expect.objectContaining({ id: 'backup-credit-purchase', paymentTerm: 'credit', dueDate: '2027-01-10' }),
    ]))
  })

  it('reemplaza los datos existentes al importar un respaldo válido', async () => {
    const source = await createContext()
    const target = await createContext()
    await seedCompleteBackupData(source.storage)
    await target.storage.repositories.categories.put({ id: 'old-category', name: 'Anterior', expiryAlertDays: 1 })
    await target.storage.repositories.settings.put({ id: 'old-setting', value: true })
    const blob = await source.backup.exportBackup()

    const result = await target.backup.importBackup(new File([await blob.text()], 'respaldo.json', { type: 'application/json' }))

    expect(result.ok).toBe(true)
    await expect(target.storage.repositories.categories.get('old-category')).resolves.toBeUndefined()
    await expect(target.storage.repositories.settings.get('old-setting')).resolves.toBeUndefined()
    await expect(target.storage.repositories.presentations.list()).resolves.toHaveLength(1)
    await expect(target.storage.repositories.combos.list()).resolves.toHaveLength(1)
    await expect(target.storage.repositories.productImages.list()).resolves.toHaveLength(1)
  })

  it('rechaza referencia rota o campo inválido sin alterar datos ni quitar triggers', async () => {
    const context = await createContext()
    await seedCompleteBackupData(context.storage)
    const baseline = await context.storage.exportSnapshot()
    const restoreSpy = vi.spyOn(context.storage, 'restoreSnapshot')
    const validBlob = await context.backup.exportBackup()
    const validPayload = JSON.parse(await validBlob.text()) as { lots: Array<Record<string, unknown>> }

    validPayload.lots.push({ id: 'broken-lot', productId: 'missing-product', expiryDate: '2027-01-01', unitCostCents: 100, receivedAt: '2026-12-10T10:00:00.000Z' })
    const brokenReference = await context.backup.importBackup(new File([JSON.stringify(validPayload)], 'referencia-rota.json', { type: 'application/json' }))
    expect(brokenReference.ok).toBe(false)
    if (!brokenReference.ok) expect(brokenReference.error.why).toMatch(/producto inexistente/i)

    const invalidPayload = JSON.parse(await validBlob.text()) as { products: Array<Record<string, unknown>> }
    const firstProduct = invalidPayload.products[0]
    if (!firstProduct) throw new Error('El respaldo de prueba no tiene productos.')
    firstProduct.priceCents = -1
    const invalidField = await context.backup.importBackup(new File([JSON.stringify(invalidPayload)], 'campo-invalido.json', { type: 'application/json' }))
    expect(invalidField.ok).toBe(false)
    if (!invalidField.ok) {
      expect(invalidField.error.what).toContain('respaldo tiene un formato')
      expect(invalidField.error.how).toMatch(/Exporta de nuevo/)
    }
    expect(restoreSpy).not.toHaveBeenCalled()
    await expect(context.storage.exportSnapshot()).resolves.toEqual(baseline)
    await expect(context.driver.execute("UPDATE sales SET total_cents = total_cents + 1 WHERE id = 'backup-sale'")).rejects.toThrow()
    await expect(context.driver.execute("DELETE FROM stock_movements WHERE id = 'backup-sale-movement'")).rejects.toThrow()
  })

  it('exporta e importa 200 imágenes de 30 KB y reporta tamaño y duración', async () => {
    const source = await createContext()
    const target = await createContext()
    const imageData = encodeImageBase64(Uint8Array.from({ length: 30 * 1024 }, (_, index) => index % 251))
    await source.storage.transaction(async (repos) => {
      await repos.categories.put({ id: 'perf-category', name: 'Prueba', expiryAlertDays: 7 })
      for (let index = 0; index < 200; index++) {
        const id = `perf-product-${index.toString().padStart(3, '0')}`
        await repos.products.put({ id, name: `Producto ${index}`, categoryId: 'perf-category', priceCents: 100, costCents: 50, minStock: 0, isFavorite: false, active: true })
        await repos.productImages.put({ id: `perf-image-${index.toString().padStart(3, '0')}`, productId: id, mimeType: 'image/jpeg', dataBase64: imageData, createdAt: '2026-12-10T10:00:00.000Z' })
      }
    })

    const exportStart = performance.now()
    const blob = await source.backup.exportBackup()
    const exportMs = performance.now() - exportStart
    const file = new File([await blob.arrayBuffer()], 'imagenes.json', { type: 'application/json' })
    const importStart = performance.now()
    const result = await target.backup.importBackup(file)
    const importMs = performance.now() - importStart

    expect(result.ok).toBe(true)
    expect(await target.storage.repositories.products.list()).toHaveLength(200)
    expect(await target.storage.repositories.productImages.list()).toHaveLength(200)
    console.info(`Respaldo SQLite: ${blob.size} bytes; exportación ${exportMs.toFixed(2)} ms; importación ${importMs.toFixed(2)} ms`)
  }, 60_000)

  it('exporta y restaura una foto coherente mientras se encola una escritura', async () => {
    const baseDriver = await MemoryDriver.open()
    drivers.push(baseDriver)
    await applyMigrations(baseDriver)
    const pausedDriver = new PauseAtCategoryReadDriver(baseDriver)
    const storage = new SqliteStorage(pausedDriver)
    const backup = new BackupServiceImpl(storage, createBackupAuth())
    const exportPromise = backup.exportBackup()
    await pausedDriver.categoryReadStarted
    const writePromise = storage.transaction(async (repos) => {
      await repos.categories.put({ id: 'concurrent-category', name: 'Concurrente', expiryAlertDays: 7 })
      await repos.products.put({ id: 'concurrent-product', name: 'Producto', categoryId: 'concurrent-category', priceCents: 100, costCents: 50, minStock: 0, isFavorite: false, active: true })
    })
    pausedDriver.resumeCategoryRead()

    const exported = JSON.parse(await (await exportPromise).text()) as { categories: unknown[]; products: unknown[] }
    await writePromise

    expect(exported.categories).toEqual([])
    expect(exported.products).toEqual([])
    await expect(storage.repositories.products.list()).resolves.toHaveLength(1)
  })
})

class PauseAtCategoryReadDriver implements SqlDriver {
  private releaseRead: (() => void) | undefined
  private signalRead: (() => void) | undefined
  private paused = false
  readonly categoryReadStarted = new Promise<void>((resolve) => { this.signalRead = resolve })
  private readonly readGate = new Promise<void>((resolve) => { this.releaseRead = resolve })

  constructor(private readonly inner: SqlDriver) {}

  execute(sql: string, parameters?: readonly SqlValue[]): Promise<void> { return this.inner.execute(sql, parameters) }
  query<T extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]): Promise<T[]> { return this.inner.query<T>(sql, parameters) }
  close(): Promise<void> { return this.inner.close() }

  transaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    return this.inner.transaction(async (transaction) => work({
      execute: (sql, parameters) => transaction.execute(sql, parameters),
      query: async <R extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]) => {
        const rows = await transaction.query<R>(sql, parameters)
        if (!this.paused && sql.includes('FROM categories')) {
          this.paused = true
          this.signalRead?.()
          await this.readGate
        }
        return rows
      },
    }))
  }

  resumeCategoryRead(): void { this.releaseRead?.() }
}

async function seedCompleteBackupData(storage: SqliteStorage): Promise<void> {
  await storage.transaction(async (repos) => {
    const user = { id: 'backup-owner', name: 'Dueño', role: 'owner' as const, active: true, passwordHash: 'hash-secreto' }
    const category = { id: 'backup-category', name: 'Bebidas', expiryAlertDays: 7 }
    const product = { id: 'backup-product', name: 'Ron', categoryId: category.id, priceCents: 100, costCents: 50, minStock: 1, isFavorite: true, active: true }
    const lot = { id: 'backup-lot', productId: product.id, expiryDate: '2027-01-10', unitCostCents: 50, receivedAt: '2026-12-10T10:00:00.000Z' }
    const supplier = { id: 'backup-supplier', name: 'Central', phone: '', orderChannel: 'WhatsApp', notes: '', active: true }
    const openSession = { id: 'backup-open-session', sellerId: user.id, openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 500 }
    const closedSession = { id: 'backup-closed-session', sellerId: user.id, openedAt: '2026-12-09T10:00:00.000Z', openingFloatCents: 500, closedAt: '2026-12-10T19:00:00.000Z', closing: { countedCents: 500, expectedCents: 500, differenceCents: 0, explanation: '' } }
    const cashPurchase = { id: 'backup-cash-purchase', supplierId: supplier.id, paymentTerm: 'cash' as const, lines: [{ productId: product.id, lotId: lot.id, quantity: 1, unitCostCents: 50, lineTotalCents: 50, expiryDate: lot.expiryDate }], totalCents: 50, paidCents: 50, notes: '', userId: user.id, createdAt: '2026-12-10T10:00:00.000Z' }
    const creditPurchase = { id: 'backup-credit-purchase', supplierId: supplier.id, paymentTerm: 'credit' as const, dueDate: '2027-01-10', lines: [{ productId: product.id, lotId: lot.id, quantity: 2, unitCostCents: 50, lineTotalCents: 100, expiryDate: lot.expiryDate }], totalCents: 100, paidCents: 50, notes: '', userId: user.id, createdAt: '2026-12-10T10:01:00.000Z' }
    const sale = { id: 'backup-sale', cashSessionId: openSession.id, sellerId: user.id, lines: [{ type: 'product' as const, productId: product.id, lotId: lot.id, quantity: 1, unitPriceCents: 100, unitCostCents: 50, stockMovementIds: ['backup-sale-movement'] }], totalCents: 100, payment: { type: 'cash' as const, receivedCents: 100, changeCents: 0 }, createdAt: '2026-12-10T11:00:00.000Z' }
    await repos.users.put(user)
    await repos.categories.put(category)
    await repos.products.put(product)
    await repos.suppliers.put(supplier)
    await repos.cashSessions.put(openSession)
    await repos.cashSessions.put(closedSession)
    await repos.lots.put(lot)
    await repos.stockMovements.add({ id: 'backup-receipt', productId: product.id, lotId: lot.id, occurredAt: lot.receivedAt, userId: user.id, type: 'receipt', quantity: 5 })
    await repos.stockMovements.add({ id: 'backup-sale-movement', productId: product.id, lotId: lot.id, occurredAt: sale.createdAt, userId: user.id, type: 'sale', quantity: 1, saleId: sale.id })
    await repos.sales.add(sale)
    await repos.purchases.put(cashPurchase)
    await repos.purchases.put(creditPurchase)
    await repos.presentations.put({ id: 'backup-presentation', productId: product.id, name: 'Caja x12', unitsPerPresentation: 12, priceCents: 1000, active: true })
    await repos.combos.put({ id: 'backup-combo', name: 'Combo', priceCents: 150, active: true, components: [{ productId: product.id, quantity: 1 }] })
    await repos.productImages.put({ id: 'backup-image', productId: product.id, mimeType: 'image/jpeg', dataBase64: encodeImageBase64(new Uint8Array([255, 216, 255, 217])), createdAt: '2026-12-10T10:00:00.000Z' })
    await repos.settings.put({ id: 'backup-setting', value: { enabled: true } })
  })
}
