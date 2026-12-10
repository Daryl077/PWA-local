import { describe, expect, it } from 'vitest'

import type { CashExpense, CashSession, Product, Sale, StockMovement, UserRecord, WasteReason } from '../../../contracts/entities'
import type { Payment } from '../../../contracts/entities'
import type { AuthService, DailyShiftReport, ProductProfitReport, WasteAndExpiryReport } from '../../../contracts/services'
import { MemoryStorage } from '../testing/memory-storage'
import { ReportsServiceImpl } from './reports-service'

const OWNER: UserRecord = {
  id: 'user-owner',
  name: 'Ana Dueña',
  role: 'owner',
  active: true,
  passwordHash: 'hash',
}
const SELLER: UserRecord = {
  id: 'user-seller',
  name: 'Luis Vende',
  role: 'seller',
  active: true,
  passwordHash: 'hash',
}

function createAuth(role: 'owner' | 'seller'): Pick<AuthService, 'can'> {
  return {
    can: (action: string) => action === 'view_reports' ? role === 'owner' : true,
  }
}

function makeStorageWithUser(role: 'owner' | 'seller') {
  const storage = new MemoryStorage()
  void storage.repositories.users.put(role === 'owner' ? OWNER : SELLER)
  return storage
}

function serviceFor(role: 'owner' | 'seller') {
  return new ReportsServiceImpl({ storage: makeStorageWithUser(role), auth: createAuth(role) })
}

const PRODUCT_BEER: Product = {
  id: 'prod-beer',
  name: 'Cerveza 620 ml',
  categoryId: 'cat-1',
  priceCents: 1500,
  costCents: 900,
  minStock: 5,
  isFavorite: false,
  active: true,
}
const PRODUCT_WINE: Product = {
  id: 'prod-wine',
  name: 'Vino tinto',
  categoryId: 'cat-2',
  priceCents: 2000,
  costCents: 1200,
  minStock: 3,
  isFavorite: true,
  active: true,
}

function makeSale(overrides: {
  id?: string
  cashSessionId: string
  sellerId: string
  createdAt: string
  totalCents: number
  payment: Payment
  lines: Array<{ productId: string; lotId: string; quantity: number; unitPriceCents: number; unitCostCents: number }>
}): Sale {
  return {
    id: overrides.id ?? `sale-${globalThis.crypto.randomUUID()}`,
    cashSessionId: overrides.cashSessionId,
    sellerId: overrides.sellerId,
    lines: overrides.lines.map((line) => ({ type: 'product', ...line, stockMovementIds: [] })),
    totalCents: overrides.totalCents,
    payment: overrides.payment,
    createdAt: overrides.createdAt,
  }
}

function cashPayment(): Payment {
  return { type: 'cash', receivedCents: 2000, changeCents: 500 }
}

function qrPayment(): Payment {
  return { type: 'qr', receiptConfirmed: true }
}

function makeSession(overrides: {
  id?: string
  sellerId: string
  openedAt: string
  closedAt?: string
  openingFloatCents: number
  closing?: { countedCents: number; differenceCents: number; explanation: string; expectedCents: number }
}): CashSession {
  return {
    id: overrides.id ?? `session-${globalThis.crypto.randomUUID()}`,
    sellerId: overrides.sellerId,
    openedAt: overrides.openedAt,
    closedAt: overrides.closedAt,
    openingFloatCents: overrides.openingFloatCents,
    closing: overrides.closing,
  }
}

function makeExpense(overrides: {
  id?: string
  cashSessionId: string
  amountCents: number
  createdAt: string
}): CashExpense {
  return {
    id: overrides.id ?? `expense-${globalThis.crypto.randomUUID()}`,
    cashSessionId: overrides.cashSessionId,
    amountCents: overrides.amountCents,
    description: 'Gasto de prueba',
    createdAt: overrides.createdAt,
  }
}

function makeMovement(overrides: {
  id?: string
  lotId: string
  productId: string
  type: StockMovement['type']
  occurredAt: string
  quantity?: number
  delta?: number
  reason?: WasteReason
  lossCents?: number
  userId?: string
  saleId?: string
}): StockMovement {
  switch (overrides.type) {
    case 'receipt':
      return makeReceiptMovement(overrides)
    case 'sale':
      return makeSaleMovement(overrides)
    case 'waste':
      return makeWasteMovement(overrides)
    case 'adjustment':
      return makeAdjustmentMovement(overrides)
  }
}

type MovementOverrides = Parameters<typeof makeMovement>[0]

function movementBase(overrides: MovementOverrides) {
  return {
    id: overrides.id ?? `mov-${globalThis.crypto.randomUUID()}`,
    productId: overrides.productId,
    lotId: overrides.lotId,
    occurredAt: overrides.occurredAt,
    userId: overrides.userId ?? 'user-owner',
  }
}

function makeReceiptMovement(overrides: MovementOverrides): StockMovement {
  return { ...movementBase(overrides), type: 'receipt', quantity: overrides.quantity ?? 0 }
}

function makeSaleMovement(overrides: MovementOverrides): StockMovement {
  return {
    ...movementBase(overrides),
    type: 'sale',
    quantity: overrides.quantity ?? 0,
    saleId: overrides.saleId ?? 'sale-x',
  }
}

function makeWasteMovement(overrides: MovementOverrides): StockMovement {
  return {
    ...movementBase(overrides),
    type: 'waste',
    quantity: overrides.quantity ?? 0,
    reason: overrides.reason ?? 'expired',
    lossCents: overrides.lossCents ?? 0,
  }
}

function makeAdjustmentMovement(overrides: MovementOverrides): StockMovement {
  return {
    ...movementBase(overrides),
    type: 'adjustment',
    delta: overrides.delta ?? 0,
    reason: overrides.reason ?? 'conteo',
  }
}

async function seed(storage: MemoryStorage): Promise<void> {
  await storage.repositories.products.put(PRODUCT_BEER)
  await storage.repositories.products.put(PRODUCT_WINE)
}

describe('ReportsServiceImpl: permiso de acceso (RF-SEG-02, RF-SEG-04)', () => {
  it('el Dueño puede consultar los reportes', async () => {
    const reports = serviceFor('owner')
    const result = await reports.getDailyShiftSummary('2026-12-01')
    expect(result.ok).toBe(true)
  })

  it('un Vendedor recibe error de permiso en resumen diario (RF-RPT-01)', async () => {
    const reports = serviceFor('seller')
    const result = await reports.getDailyShiftSummary('2026-12-01')

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('NOT_AUTHORIZED')
      expect(result.error.what).not.toBe('')
      expect(result.error.why).not.toBe('')
      expect(result.error.how).not.toBe('')
    }
  })

  it('un Vendedor recibe error de permiso en ganancias por producto (RF-RPT-02)', async () => {
    const reports = serviceFor('seller')
    const result = await reports.getProductProfits('2026-12-01', '2026-12-31')

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_AUTHORIZED')
  })

  it('un Vendedor recibe error de permiso en mermas y vencimientos (RF-RPT-04)', async () => {
    const reports = serviceFor('seller')
    const result = await reports.getWasteAndExpiryReport('2026-12-01', '2026-12-31', '2026-12-10')

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_AUTHORIZED')
  })

  it('sin sesión abierta no se puede consultar ningún reporte', async () => {
    const storage = new MemoryStorage()
    const reports = new ReportsServiceImpl({
      storage,
      auth: { currentUser: () => null, can: () => false } as never,
    })

    const result = await reports.getDailyShiftSummary('2026-12-01')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_AUTHORIZED')
  })
})

describe('ReportsServiceImpl: resumen diario por turno y vendedor (RF-RPT-01, R-08)', () => {
  it('resume fondo, ventas efectivo/QR, gastos, esperado, contado y diferencia del turno', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)
    const session = makeSession({
      sellerId: OWNER.id,
      openedAt: '2026-12-05T08:00:00.000Z',
      openingFloatCents: 20_000,
      closing: { countedCents: 149_500, expectedCents: 150_000, differenceCents: -500, explanation: 'Faltante menor' },
    })
    await storage.repositories.cashSessions.put(session)

    const cashSale = makeSale({
      cashSessionId: session.id,
      sellerId: OWNER.id,
      createdAt: '2026-12-05T10:00:00.000Z',
      totalCents: 10_000,
      payment: cashPayment(),
      lines: [{ productId: PRODUCT_BEER.id, lotId: 'lot-1', quantity: 1, unitPriceCents: 1000, unitCostCents: 600 }],
    })
    const qrSale = makeSale({
      cashSessionId: session.id,
      sellerId: OWNER.id,
      createdAt: '2026-12-05T11:00:00.000Z',
      totalCents: 4_000,
      payment: qrPayment(),
      lines: [{ productId: PRODUCT_WINE.id, lotId: 'lot-2', quantity: 2, unitPriceCents: 2000, unitCostCents: 1200 }],
    })
    await storage.repositories.sales.add(cashSale)
    await storage.repositories.sales.add(qrSale)
    await storage.repositories.cashExpenses.add(makeExpense({
      cashSessionId: session.id,
      amountCents: 1_000,
      createdAt: '2026-12-05T12:00:00.000Z',
    }))

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getDailyShiftSummary('2026-12-05')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toHaveLength(1)
    const report = result.value[0] as DailyShiftReport
    expect(session.id).toBe(report.sessionId)
    expect(report.sellerName).toBe('Ana Dueña')
    expect(report.openingFloatCents).toBe(20_000)
    expect(report.cashSalesCents).toBe(10_000)
    expect(report.qrSalesCents).toBe(4_000)
    expect(report.totalSalesCents).toBe(14_000)
    expect(report.expensesCents).toBe(1_000)
    expect(report.expectedCashCents).toBe(20_000 + 10_000 - 1_000)
    expect(report.countedCents).toBe(149_500)
    expect(report.differenceCents).toBe(-500)
  })

  it('turnos de otros días y ventas fuera de fecha no aparecen', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)
    const sessionDay1 = makeSession({
      sellerId: OWNER.id,
      openedAt: '2026-12-05T08:00:00.000Z',
      openingFloatCents: 10_000,
    })
    const sessionDay2 = makeSession({
      sellerId: OWNER.id,
      openedAt: '2026-12-06T08:00:00.000Z',
      openingFloatCents: 10_000,
    })
    await storage.repositories.cashSessions.put(sessionDay1)
    await storage.repositories.cashSessions.put(sessionDay2)

    const saleDay1 = makeSale({
      cashSessionId: sessionDay1.id,
      sellerId: OWNER.id,
      createdAt: '2026-12-05T10:00:00.000Z',
      totalCents: 5_000,
      payment: cashPayment(),
      lines: [],
    })
    const saleDay2InSession1 = makeSale({
      cashSessionId: sessionDay1.id,
      sellerId: OWNER.id,
      createdAt: '2026-12-06T10:00:00.000Z',
      totalCents: 9_000,
      payment: cashPayment(),
      lines: [],
    })
    await storage.repositories.sales.add(saleDay1)
    await storage.repositories.sales.add(saleDay2InSession1)

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getDailyShiftSummary('2026-12-05')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toHaveLength(1)
    expect(result.value[0]!.totalSalesCents).toBe(5_000)
  })

  it('sin turnos en la fecha devuelve lista vacía', async () => {
    const reports = serviceFor('owner')
    const result = await reports.getDailyShiftSummary('2026-12-25')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toEqual([])
  })
})

describe('ReportsServiceImpl: ganancias y márgenes por producto (RF-RPT-02, R-07)', () => {
  it('reparte el ingreso del combo y calcula costos de los lotes de cada componente (RF-POS-07, R-13)', async () => {
    const storage = makeStorageWithUser('owner')
    const ron = { ...PRODUCT_BEER, id: 'prod-ron', name: 'Ron', priceCents: 8000 }
    const cola = { ...PRODUCT_BEER, id: 'prod-cola', name: 'Coca-Cola 2 L', priceCents: 1500 }
    const ice = { ...PRODUCT_BEER, id: 'prod-ice', name: 'Hielo', priceCents: 500 }
    for (const product of [ron, cola, ice]) await storage.repositories.products.put(product)
    const componentData = [
      { product: ron, unitCostCents: 6000, movementId: 'move-ron', lotId: 'lot-ron' },
      { product: cola, unitCostCents: 1100, movementId: 'move-cola', lotId: 'lot-cola' },
      { product: ice, unitCostCents: 250, movementId: 'move-ice', lotId: 'lot-ice' },
    ]
    for (const item of componentData) {
      await storage.repositories.lots.put({
        id: item.lotId, productId: item.product.id, expiryDate: '2027-01-01',
        unitCostCents: item.unitCostCents, receivedAt: '2026-11-01T10:00:00.000Z',
      })
      await storage.repositories.stockMovements.add({
        id: item.movementId, type: 'sale', productId: item.product.id, lotId: item.lotId,
        quantity: 1, saleId: 'sale-combo-profit', userId: OWNER.id, occurredAt: '2026-12-10T10:00:00.000Z',
      })
    }
    await storage.repositories.sales.add({
      id: 'sale-combo-profit', cashSessionId: 'session-1', sellerId: OWNER.id,
      createdAt: '2026-12-10T10:00:00.000Z', totalCents: 9000, payment: cashPayment(),
      lines: [{
        type: 'combo', comboId: 'combo-fiesta', quantity: 1, unitPriceCents: 9000,
        components: [
          { productId: ron.id, quantity: 1, normalUnitPriceCents: 8000 },
          { productId: cola.id, quantity: 1, normalUnitPriceCents: 1500 },
          { productId: ice.id, quantity: 1, normalUnitPriceCents: 500 },
        ],
        stockMovementIds: componentData.map(({ movementId }) => movementId),
      }],
    })

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getProductProfits('2026-12-01', '2026-12-31')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.map(({ productId, revenueCents, costCents, profitCents }) => ({ productId, revenueCents, costCents, profitCents }))).toEqual(expect.arrayContaining([
      { productId: ron.id, revenueCents: 7200, costCents: 6000, profitCents: 1200 },
      { productId: ice.id, revenueCents: 450, costCents: 250, profitCents: 200 },
      { productId: cola.id, revenueCents: 1350, costCents: 1100, profitCents: 250 },
    ]))
    expect(result.value.reduce((sum, item) => sum + item.profitCents, 0)).toBe(1650)
  })

  it('asigna el centavo sobrante al primer componente cuando empatan los residuos (R-13)', async () => {
    const storage = makeStorageWithUser('owner')
    const products = [
      { ...PRODUCT_BEER, id: 'prod-first', name: 'Primero', priceCents: 100 },
      { ...PRODUCT_BEER, id: 'prod-second', name: 'Segundo', priceCents: 100 },
      { ...PRODUCT_BEER, id: 'prod-third', name: 'Tercero', priceCents: 100 },
    ]
    for (const product of products) await storage.repositories.products.put(product)
    const movements: StockMovement[] = []
    for (const [index, product] of products.entries()) {
      const lotId = `lot-${index}`
      const movementId = `move-${index}`
      await storage.repositories.lots.put({ id: lotId, productId: product.id, expiryDate: '2027-01-01', unitCostCents: 0, receivedAt: '2026-11-01T10:00:00.000Z' })
      movements.push({ id: movementId, type: 'sale', productId: product.id, lotId, quantity: 1, saleId: 'sale-cent', userId: OWNER.id, occurredAt: '2026-12-10T10:00:00.000Z' })
      await storage.repositories.stockMovements.add(movements[index]!)
    }
    await storage.repositories.sales.add({
      id: 'sale-cent', cashSessionId: 'session-1', sellerId: OWNER.id,
      createdAt: '2026-12-10T10:00:00.000Z', totalCents: 1, payment: cashPayment(),
      lines: [{
        type: 'combo', comboId: 'combo-cent', quantity: 1, unitPriceCents: 1,
        components: products.map((product) => ({ productId: product.id, quantity: 1, normalUnitPriceCents: 100 })),
        stockMovementIds: movements.map(({ id }) => id),
      }],
    })

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getProductProfits('2026-12-01', '2026-12-31')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.find((item) => item.productId === products[0]!.id)?.revenueCents).toBe(1)
    expect(result.value.find((item) => item.productId === products[1]!.id)?.revenueCents).toBe(0)
    expect(result.value.find((item) => item.productId === products[2]!.id)?.revenueCents).toBe(0)
  })

  it('calcula la ganancia de una presentación con el costo de cada lote consumido (RF-INV-08)', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)
    await storage.repositories.lots.put({
      id: 'lot-case-a', productId: PRODUCT_BEER.id, expiryDate: '2027-01-01',
      unitCostCents: 800, receivedAt: '2026-11-01T10:00:00.000Z',
    })
    await storage.repositories.lots.put({
      id: 'lot-case-b', productId: PRODUCT_BEER.id, expiryDate: '2027-02-01',
      unitCostCents: 1400, receivedAt: '2026-11-02T10:00:00.000Z',
    })
    await storage.repositories.stockMovements.add({
      id: 'movement-case-a', type: 'sale', productId: PRODUCT_BEER.id, lotId: 'lot-case-a',
      quantity: 8, saleId: 'sale-presentation', userId: OWNER.id, occurredAt: '2026-12-10T10:00:00.000Z',
    })
    await storage.repositories.stockMovements.add({
      id: 'movement-case-b', type: 'sale', productId: PRODUCT_BEER.id, lotId: 'lot-case-b',
      quantity: 4, saleId: 'sale-presentation', userId: OWNER.id, occurredAt: '2026-12-10T10:00:00.000Z',
    })
    await storage.repositories.sales.add({
      id: 'sale-presentation', cashSessionId: 'session-1', sellerId: OWNER.id,
      createdAt: '2026-12-10T10:00:00.000Z', totalCents: 15_000,
      payment: cashPayment(),
      lines: [{ type: 'presentation', presentationId: 'case-x12', productId: PRODUCT_BEER.id,
        quantity: 1, unitsPerPresentation: 12, unitPriceCents: 15_000,
        stockMovementIds: ['movement-case-a', 'movement-case-b'] }],
    })

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getProductProfits('2026-12-01', '2026-12-31')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toMatchObject([{
      productId: PRODUCT_BEER.id, unitsSold: 12, revenueCents: 15_000,
      costCents: 12_000, profitCents: 3_000, marginPercent: 20,
    }])
  })

  it('usa el costo real del lote vendido y calcula margen exacto en centavos', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)

    const sale = makeSale({
      cashSessionId: 'session-1',
      sellerId: OWNER.id,
      createdAt: '2026-12-10T10:00:00.000Z',
      totalCents: 3_000,
      payment: cashPayment(),
      lines: [
        { productId: PRODUCT_BEER.id, lotId: 'lot-a', quantity: 2, unitPriceCents: 1500, unitCostCents: 900 },
      ],
    })
    await storage.repositories.sales.add(sale)

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getProductProfits('2026-12-01', '2026-12-31')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toHaveLength(1)
    const report = result.value[0] as ProductProfitReport
    expect(report.productId).toBe(PRODUCT_BEER.id)
    expect(report.productName).toBe('Cerveza 620 ml')
    expect(report.unitsSold).toBe(2)
    expect(report.revenueCents).toBe(3_000)
    expect(report.costCents).toBe(1_800)
    expect(report.profitCents).toBe(1_200)
    expect(report.marginPercent).toBe(40)
  })

  it('agrupa varias ventas y productos del período, excluye los de fuera de rango', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)

    const saleIn = makeSale({
      cashSessionId: 'session-1',
      sellerId: OWNER.id,
      createdAt: '2026-12-15T10:00:00.000Z',
      totalCents: 15_000,
      payment: cashPayment(),
      lines: [
        { productId: PRODUCT_BEER.id, lotId: 'lot-a', quantity: 1, unitPriceCents: 1500, unitCostCents: 900 },
        { productId: PRODUCT_WINE.id, lotId: 'lot-b', quantity: 1, unitPriceCents: 2000, unitCostCents: 1200 },
      ],
    })
    const saleOutOfRange = makeSale({
      cashSessionId: 'session-1',
      sellerId: OWNER.id,
      createdAt: '2027-01-10T10:00:00.000Z',
      totalCents: 100_000,
      payment: cashPayment(),
      lines: [{ productId: PRODUCT_BEER.id, lotId: 'lot-a', quantity: 10, unitPriceCents: 1500, unitCostCents: 900 }],
    })
    await storage.repositories.sales.add(saleIn)
    await storage.repositories.sales.add(saleOutOfRange)

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getProductProfits('2026-12-01', '2026-12-31')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toHaveLength(2)
    const beer = result.value.find((r) => r.productId === PRODUCT_BEER.id)!
    expect(beer.unitsSold).toBe(1)
    expect(beer.revenueCents).toBe(1500)
    expect(beer.costCents).toBe(900)
    expect(beer.profitCents).toBe(600)
    expect(beer.marginPercent).toBe(40)
    const wine = result.value.find((r) => r.productId === PRODUCT_WINE.id)!
    expect(wine.marginPercent).toBe(40)
  })

  it('sin ventas en el período devuelve lista vacía', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)
    const reports = serviceFor('owner')
    const result = await reports.getProductProfits('2026-12-01', '2026-12-31')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value).toEqual([])
  })
})

describe('ReportsServiceImpl: mermas y lotes por vencer (RF-RPT-04)', () => {
  it('lista mermas del período con pérdida en centavos, el total y lotes con stock que vencen en el rango', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)

    const lotExpiring = {
      id: 'lot-expiring',
      productId: PRODUCT_BEER.id,
      expiryDate: '2026-12-20',
      unitCostCents: 900,
      receivedAt: '2026-11-01T10:00:00.000Z',
    }
    const lotOutside = {
      id: 'lot-outside',
      productId: PRODUCT_WINE.id,
      expiryDate: '2027-01-20',
      unitCostCents: 1200,
      receivedAt: '2026-11-01T10:00:00.000Z',
    }
    await storage.repositories.lots.put(lotExpiring)
    await storage.repositories.lots.put(lotOutside)

    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-receipt',
      lotId: lotExpiring.id,
      productId: PRODUCT_BEER.id,
      type: 'receipt',
      occurredAt: '2026-11-05T10:00:00.000Z',
      quantity: 10,
    }))
    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-sale',
      lotId: lotExpiring.id,
      productId: PRODUCT_BEER.id,
      type: 'sale',
      occurredAt: '2026-12-10T10:00:00.000Z',
      quantity: 3,
      saleId: 'sale-s1',
    }))
    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-waste-in',
      lotId: lotExpiring.id,
      productId: PRODUCT_BEER.id,
      type: 'waste',
      occurredAt: '2026-12-15T10:00:00.000Z',
      quantity: 2,
      reason: 'expired',
      lossCents: 1_800,
    }))
    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-waste-out',
      lotId: lotExpiring.id,
      productId: PRODUCT_BEER.id,
      type: 'waste',
      occurredAt: '2026-11-01T10:00:00.000Z',
      quantity: 1,
      reason: 'broken',
      lossCents: 900,
    }))
    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-receipt-outside',
      lotId: lotOutside.id,
      productId: PRODUCT_WINE.id,
      type: 'receipt',
      occurredAt: '2026-11-05T10:00:00.000Z',
      quantity: 5,
    }))
    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-sale-outside',
      lotId: lotOutside.id,
      productId: PRODUCT_WINE.id,
      type: 'sale',
      occurredAt: '2026-12-10T10:00:00.000Z',
      quantity: 5,
      saleId: 'sale-s2',
    }))

    const reports = new ReportsServiceImpl({ storage, auth: createAuth('owner') })
    const result = await reports.getWasteAndExpiryReport('2026-12-01', '2026-12-31', '2026-12-10')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    const report = result.value as WasteAndExpiryReport
    expect(report.wastes).toHaveLength(1)
    expect(report.wastes[0]!.movementId).toBe('mov-waste-in')
    expect(report.wastes[0]!.productName).toBe('Cerveza 620 ml')
    expect(report.wastes[0]!.quantity).toBe(2)
    expect(report.wastes[0]!.lossCents).toBe(1_800)
    expect(report.totalWasteLossCents).toBe(1_800)

    expect(report.expiringLots).toHaveLength(1)
    expect(report.expiringLots[0]!.lotId).toBe(lotExpiring.id)
    expect(report.expiringLots[0]!.productName).toBe('Cerveza 620 ml')
    expect(report.expiringLots[0]!.expiryDate).toBe('2026-12-20')
    expect(report.expiringLots[0]!.daysLeft).toBe(10)
    expect(report.expiringLots[0]!.unitCostCents).toBe(900)
  })

  it('excluye lotes sin stock y fuera de rango de vencimiento', async () => {
    const storage = makeStorageWithUser('owner')
    await seed(storage)

    const lotNoStock = {
      id: 'lot-no-stock',
      productId: PRODUCT_BEER.id,
      expiryDate: '2026-12-20',
      unitCostCents: 900,
      receivedAt: '2026-11-01T10:00:00.000Z',
    }
    await storage.repositories.lots.put(lotNoStock)
    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-receipt',
      lotId: lotNoStock.id,
      productId: PRODUCT_BEER.id,
      type: 'receipt',
      occurredAt: '2026-11-05T10:00:00.000Z',
      quantity: 5,
    }))
    await storage.repositories.stockMovements.add(makeMovement({
      id: 'mov-sale-all',
      lotId: lotNoStock.id,
      productId: PRODUCT_BEER.id,
      type: 'sale',
      occurredAt: '2026-12-10T10:00:00.000Z',
      quantity: 5,
      saleId: 'sale-s3',
    }))

    const reports = serviceFor('owner')
    const result = await reports.getWasteAndExpiryReport('2026-12-01', '2026-12-31', '2026-12-10')

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.expiringLots).toEqual([])
    expect(result.value.totalWasteLossCents).toBe(0)
  })
})
