// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Result } from '../../contracts/common'
import type { UserInfo } from '../../contracts/entities'
import type { AuthService } from '../../contracts/services'
import { BackupServiceImpl } from '../../features/backup'
import { CashServiceImpl } from '../../features/cash'
import { InventoryServiceImpl } from '../../features/inventory'
import { ReportsServiceImpl } from '../../features/reports'
import { SalesServiceImpl } from '../../features/sales'
import { encodeImageBase64 } from './image-bytes'
import { createTestSqliteStorage } from './testing'
import type { SqliteStorage } from './sqlite-storage'

const TODAY = '2026-12-10'
const NOW = '2026-12-10T15:00:00.000Z'
const seller: UserInfo = { id: 'seller-i1', name: 'Vendedora I1', role: 'seller', active: true }
const storages: SqliteStorage[] = []

function unusedResult<T>(): Result<T> {
  return { ok: false as const, error: { code: 'NOT_USED', what: 'No aplica.', why: 'No se usa en esta prueba.', how: 'Continúa con la operación probada.' } }
}

function createAuth(): AuthService {
  return {
    currentUser: () => seller,
    login: async () => ({ ok: true, value: seller }),
    logout: () => {},
    lock: () => {},
    can: () => true,
    createSeller: async () => unusedResult(),
    setSellerActive: async () => unusedResult(),
    resetSellerPassword: async () => unusedResult(),
    changeOwnPassword: async () => unusedResult(),
    listSellers: async () => [],
  }
}

async function createOperationalContext() {
  const storage = await createTestSqliteStorage()
  storages.push(storage)
  const auth = createAuth()
  let sequence = 0
  const newId = () => `i1-generated-${++sequence}`

  await storage.transaction(async (repos) => {
    await repos.users.put({ ...seller, passwordHash: 'test-hash' })
    await repos.categories.put({ id: 'spirits', name: 'Bebidas', expiryAlertDays: 30 })
    await repos.products.put({
      id: 'pacena', name: 'Paceña', categoryId: 'spirits', priceCents: 1400,
      costCents: 1000, minStock: 1, isFavorite: false, active: true,
    })
    await repos.products.put({
      id: 'ron', name: 'Ron', categoryId: 'spirits', priceCents: 8000,
      costCents: 6000, minStock: 1, isFavorite: false, active: true,
    })
    await repos.products.put({
      id: 'coca', name: 'Coca-Cola 2 L', categoryId: 'spirits', priceCents: 1500,
      costCents: 1100, minStock: 1, isFavorite: false, active: true,
    })
    await repos.products.put({
      id: 'ice', name: 'Hielo', categoryId: 'spirits', priceCents: 500,
      costCents: 250, minStock: 1, isFavorite: false, active: true,
    })
    await repos.lots.put({ id: 'pacena-lot-1', productId: 'pacena', expiryDate: '2027-12-31', unitCostCents: 1000, receivedAt: NOW })
    await repos.lots.put({ id: 'pacena-lot-2', productId: 'pacena', expiryDate: '2028-12-31', unitCostCents: 1000, receivedAt: NOW })
    await repos.lots.put({ id: 'ron-lot', productId: 'ron', expiryDate: '2027-12-31', unitCostCents: 6000, receivedAt: NOW })
    await repos.lots.put({ id: 'coca-lot', productId: 'coca', expiryDate: '2027-12-31', unitCostCents: 1100, receivedAt: NOW })
    await repos.lots.put({ id: 'ice-lot', productId: 'ice', expiryDate: '2027-12-31', unitCostCents: 250, receivedAt: NOW })
    await repos.stockMovements.add({ id: 'pacena-receipt-1', productId: 'pacena', lotId: 'pacena-lot-1', occurredAt: NOW, userId: seller.id, type: 'receipt', quantity: 8 })
    await repos.stockMovements.add({ id: 'pacena-receipt-2', productId: 'pacena', lotId: 'pacena-lot-2', occurredAt: NOW, userId: seller.id, type: 'receipt', quantity: 20 })
    await repos.stockMovements.add({ id: 'ron-receipt', productId: 'ron', lotId: 'ron-lot', occurredAt: NOW, userId: seller.id, type: 'receipt', quantity: 6 })
    await repos.stockMovements.add({ id: 'coca-receipt', productId: 'coca', lotId: 'coca-lot', occurredAt: NOW, userId: seller.id, type: 'receipt', quantity: 24 })
    await repos.stockMovements.add({ id: 'ice-receipt', productId: 'ice', lotId: 'ice-lot', occurredAt: NOW, userId: seller.id, type: 'receipt', quantity: 30 })
    await repos.presentations.put({ id: 'pacena-box-12', productId: 'pacena', name: 'Caja x12', unitsPerPresentation: 12, priceCents: 15000, active: true })
    await repos.combos.put({
      id: 'combo-fiesta', name: 'Fiesta', priceCents: 9000, active: true,
      components: [{ productId: 'ron', quantity: 1 }, { productId: 'coca', quantity: 1 }, { productId: 'ice', quantity: 1 }],
    })
    await repos.productImages.put({
      id: 'pacena-image', productId: 'pacena', mimeType: 'image/jpeg',
      dataBase64: encodeImageBase64(new Uint8Array([255, 216, 255, 217])), createdAt: NOW,
    })
  })

  const inventory = new InventoryServiceImpl(storage, auth, { now: () => NOW, newId })
  const cash = new CashServiceImpl(storage, auth, { now: () => NOW, newId })
  const sales = new SalesServiceImpl(storage, inventory, cash, auth, { now: () => NOW, newId })
  const reports = new ReportsServiceImpl({ storage, auth })
  const session = await cash.openSession(seller.id, 20000)
  expect(session.ok).toBe(true)
  if (!session.ok) throw new Error('No se pudo abrir la caja de integración.')

  return { storage, auth, inventory, cash, sales, reports, session: session.value }
}

async function sellBoxAndCombo(context: Awaited<ReturnType<typeof createOperationalContext>>) {
  const result = await context.sales.registerSale({
    id: 'sale-fiesta',
    sellerId: seller.id,
    lines: [
      { type: 'presentation', presentationId: 'pacena-box-12', quantity: 1 },
      { type: 'combo', comboId: 'combo-fiesta', quantity: 1 },
    ],
    payment: { type: 'cash', receivedCents: 24000 },
  }, TODAY)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error('No se pudo registrar la venta de integración.')
  return result.value
}

afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(storages.splice(0).map((storage) => storage.close()))
})

describe('integración SQLite de presentación, combo, caja y respaldo (I1)', () => {
  it('vende caja y combo con PEPS, registra movimientos, ganancia y efectivo esperado', async () => {
    const context = await createOperationalContext()
    const sale = await sellBoxAndCombo(context)

    expect(sale.totalCents).toBe(24000)
    expect(sale.lines.map((line) => line.type)).toEqual(['presentation', 'combo'])
    expect(sale.lines[0]).toMatchObject({ type: 'presentation', productId: 'pacena', unitsPerPresentation: 12, unitPriceCents: 15000 })
    expect(sale.lines[1]).toMatchObject({
      type: 'combo', unitPriceCents: 9000,
      components: [
        { productId: 'ron', normalUnitPriceCents: 8000 },
        { productId: 'coca', normalUnitPriceCents: 1500 },
        { productId: 'ice', normalUnitPriceCents: 500 },
      ],
    })

    const movements = await context.storage.repositories.stockMovements.list()
    const saleMovements = movements.filter((movement) => movement.type === 'sale')
    const stockByLot = new Map<string, number>()
    for (const movement of movements) {
      const delta = movement.type === 'receipt' ? movement.quantity : movement.type === 'sale' ? -movement.quantity : 0
      stockByLot.set(movement.lotId, (stockByLot.get(movement.lotId) ?? 0) + delta)
    }
    expect(stockByLot.get('pacena-lot-1')).toBe(0)
    expect(stockByLot.get('pacena-lot-2')).toBe(16)
    expect(stockByLot.get('ron-lot')).toBe(5)
    expect(stockByLot.get('coca-lot')).toBe(23)
    expect(stockByLot.get('ice-lot')).toBe(29)
    expect(saleMovements).toHaveLength(5)
    expect(sale.lines.every((line) => line.stockMovementIds.length > 0)).toBe(true)

    const profits = await context.reports.getProductProfits(TODAY, TODAY)
    expect(profits.ok).toBe(true)
    if (!profits.ok) throw new Error('No se pudo generar el reporte de ganancias.')
    const byProduct = new Map(profits.value.map((row) => [row.productId, row]))
    expect(byProduct.get('pacena')).toMatchObject({ revenueCents: 15000, costCents: 12000, profitCents: 3000 })
    expect(byProduct.get('ron')).toMatchObject({ revenueCents: 7200, costCents: 6000, profitCents: 1200 })
    expect(byProduct.get('coca')).toMatchObject({ revenueCents: 1350, costCents: 1100, profitCents: 250 })
    expect(byProduct.get('ice')).toMatchObject({ revenueCents: 450, costCents: 250, profitCents: 200 })
    expect(['ron', 'coca', 'ice'].reduce((sum, id) => sum + (byProduct.get(id)?.profitCents ?? 0), 0)).toBe(1650)

    const closed = await context.cash.closeSession({ cashSessionId: context.session.id, countedCents: 44000 })
    expect(closed.ok).toBe(true)
    if (!closed.ok) throw new Error('No se pudo cerrar la caja de integración.')
    expect(closed.value.closing).toMatchObject({ expectedCents: 44000, countedCents: 44000, differenceCents: 0 })
    const daily = await context.reports.getDailyShiftSummary(TODAY)
    expect(daily).toMatchObject({ ok: true, value: [expect.objectContaining({ cashSalesCents: 24000, totalSalesCents: 24000, expectedCashCents: 44000 })] })
  })

  it('exporta e importa imagen, presentación, combo y las dos líneas de venta sin cambios', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-10T15:00:00.000Z'))
    const source = await createOperationalContext()
    const targetStorage = await createTestSqliteStorage()
    storages.push(targetStorage)
    const sourceBackup = new BackupServiceImpl(source.storage, source.auth)
    const targetBackup = new BackupServiceImpl(targetStorage, source.auth)
    await sellBoxAndCombo(source)

    const backup = await sourceBackup.exportBackup()
    const json = await backup.text()
    const imported = await targetBackup.importBackup(new File([json], 'respaldo-i1.json', { type: 'application/json' }))

    expect(imported.ok).toBe(true)
    await expect((await targetBackup.exportBackup()).text()).resolves.toBe(json)
    const snapshot = await targetStorage.exportSnapshot()
    expect(snapshot.presentations).toHaveLength(1)
    expect(snapshot.combos).toHaveLength(1)
    expect(snapshot.productImages).toEqual(await source.storage.repositories.productImages.list())
    expect(snapshot.sales[0]?.lines.map((line) => line.type)).toEqual(['presentation', 'combo'])
    expect(snapshot.sales[0]?.lines[1]).toMatchObject({
      type: 'combo', components: [
        { productId: 'ron', normalUnitPriceCents: 8000 },
        { productId: 'coca', normalUnitPriceCents: 1500 },
        { productId: 'ice', normalUnitPriceCents: 500 },
      ],
    })
  })
})
