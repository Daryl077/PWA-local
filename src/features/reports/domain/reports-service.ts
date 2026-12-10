import type { AppError, Cents, Id, IsoDate, IsoDateTime, Result } from '../../../contracts/common'
import type { CashExpense, CashSession, Lot, Product, Sale, StockMovement } from '../../../contracts/entities'
import type {
  Action,
  AuthService,
  DailyShiftReport,
  ExpiringLot,
  ProductProfitReport,
  ReportsService,
  WasteAndExpiryReport,
  WasteReportEntry,
} from '../../../contracts/services'
import type { Storage } from '../../../contracts/storage'
import { todayInLaPaz } from '../../../shared/dates'

const VIEW_REPORTS: Action = 'view_reports'
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

/** Dependencias del servicio de reportes: solo lectura de almacén y autenticación. */
export type ReportsDeps = {
  storage: Storage
  auth: Pick<AuthService, 'can'>
}

/**
 * Reportes del Dueño (RF-RPT-01, RF-RPT-02, RF-RPT-04).
 * Todos los cálculos de dinero son en centavos enteros; nunca se usa float.
 */
export class ReportsServiceImpl implements ReportsService {
  constructor(private readonly deps: ReportsDeps) {}

  async getDailyShiftSummary(date: IsoDate): Promise<Result<DailyShiftReport[]>> {
    const permissionError = this.checkPermission()
    if (permissionError) return { ok: false, error: permissionError }

    const [sessions, sales, expenses, users] = await Promise.all([
      this.deps.storage.repositories.cashSessions.list(),
      this.deps.storage.repositories.sales.list(),
      this.deps.storage.repositories.cashExpenses.list(),
      this.deps.storage.repositories.users.list(),
    ])

    const sellersById = new Map(users.map((user) => [user.id, user]))
    const reports = buildDailyShiftReports(sessions, sales, expenses, sellersById, date)
    return { ok: true, value: reports }
  }

  async getProductProfits(from: IsoDate, to: IsoDate): Promise<Result<ProductProfitReport[]>> {
    const permissionError = this.checkPermission()
    if (permissionError) return { ok: false, error: permissionError }

    const [sales, products, lots, movements] = await Promise.all([
      this.deps.storage.repositories.sales.list(),
      this.deps.storage.repositories.products.list(),
      this.deps.storage.repositories.lots.list(),
      this.deps.storage.repositories.stockMovements.list(),
    ])

    const productsById = new Map(products.map((product) => [product.id, product]))
    const lotsById = new Map(lots.map((lot) => [lot.id, lot]))
    const movementsById = new Map(movements.map((movement) => [movement.id, movement]))
    const accumulators = accumulateProductProfits(sales, productsById, lotsById, movementsById, from, to)

    const reports: ProductProfitReport[] = []
    for (const accumulator of accumulators.values()) {
      const profitCents = accumulator.revenueCents - accumulator.costCents
      const marginPercent =
        accumulator.revenueCents === 0
          ? 0
          : Math.round((profitCents * 100) / accumulator.revenueCents)
      reports.push({
        productId: accumulator.productId,
        productName: accumulator.productName,
        unitsSold: accumulator.unitsSold,
        revenueCents: accumulator.revenueCents,
        costCents: accumulator.costCents,
        profitCents,
        marginPercent,
      })
    }

    reports.sort((left, right) =>
      left.productName.localeCompare(right.productName) || left.productId.localeCompare(right.productId),
    )
    return { ok: true, value: reports }
  }

  async getWasteAndExpiryReport(
    from: IsoDate,
    to: IsoDate,
    today: IsoDate,
  ): Promise<Result<WasteAndExpiryReport>> {
    const permissionError = this.checkPermission()
    if (permissionError) return { ok: false, error: permissionError }

    const [movements, lots, products] = await Promise.all([
      this.deps.storage.repositories.stockMovements.list(),
      this.deps.storage.repositories.lots.list(),
      this.deps.storage.repositories.products.list(),
    ])

    const productsById = new Map(products.map((product) => [product.id, product]))
    const stockByLot = computeStockByLot(movements)

    const wastes = filterWastesInPeriod(movements, productsById, from, to)
    const totalWasteLossCents = sumBy(wastes, (waste) => waste.lossCents)

    const expiringLots = filterExpiringLotsInPeriod(lots, productsById, stockByLot, from, to, today)

    return {
      ok: true,
      value: { wastes, totalWasteLossCents, expiringLots },
    }
  }

  private checkPermission(): AppError | null {
    if (!this.deps.auth.can(VIEW_REPORTS)) {
      return {
        code: 'NOT_AUTHORIZED',
        what: 'No se puede ver el reporte.',
        why: 'Solo el Dueño con la sesión activa puede consultar los reportes.',
        how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
      }
    }
    return null
  }
}

type ProductProfitAccumulator = {
  productId: Id
  productName: string
  unitsSold: number
  revenueCents: Cents
  costCents: Cents
}

function buildDailyShiftReports(
  sessions: CashSession[],
  sales: Sale[],
  expenses: CashExpense[],
  sellersById: Map<Id, UserInfo>,
  date: IsoDate,
): DailyShiftReport[] {
  const reports: DailyShiftReport[] = []
  for (const session of sessions) {
    if (dateInLaPaz(session.openedAt) !== date) continue

    const seller = sellersById.get(session.sellerId)
    const daySales = sales.filter(
      (sale) => sale.cashSessionId === session.id && dateInLaPaz(sale.createdAt) === date,
    )
    const dayExpenses = expenses.filter(
      (expense) => expense.cashSessionId === session.id && dateInLaPaz(expense.createdAt) === date,
    )

    const cashSalesCents = sumBy(
      daySales.filter((sale) => sale.payment.type === 'cash'),
      (sale) => sale.totalCents,
    )
    const qrSalesCents = sumBy(
      daySales.filter((sale) => sale.payment.type === 'qr'),
      (sale) => sale.totalCents,
    )
    const totalSalesCents = cashSalesCents + qrSalesCents
    const expensesCents = sumBy(dayExpenses, (expense) => expense.amountCents)

    const expectedCashCents = session.openingFloatCents + cashSalesCents - expensesCents

    const report: DailyShiftReport = {
      sessionId: session.id,
      sellerId: session.sellerId,
      sellerName: seller?.name ?? '',
      openedAt: session.openedAt,
      closedAt: session.closedAt,
      openingFloatCents: session.openingFloatCents,
      cashSalesCents,
      qrSalesCents,
      totalSalesCents,
      expensesCents,
      expectedCashCents,
    }
    if (session.closing) {
      report.countedCents = session.closing.countedCents
      report.differenceCents = session.closing.differenceCents
    }
    reports.push(report)
  }

  reports.sort((left, right) => left.openedAt.localeCompare(right.openedAt))
  return reports
}

function accumulateProductProfits(
  sales: Sale[],
  productsById: Map<Id, Product>,
  lotsById: Map<Id, Lot>,
  movementsById: Map<Id, StockMovement>,
  from: IsoDate,
  to: IsoDate,
): Map<Id, ProductProfitAccumulator> {
  const accumulators = new Map<Id, ProductProfitAccumulator>()

  for (const sale of sales) {
    const saleDate = dateInLaPaz(sale.createdAt)
    if (saleDate < from || saleDate > to) continue

    for (const line of sale.lines) {
      if (line.type === 'combo') {
        addComboLineProfit(line, accumulators, productsById, lotsById, movementsById)
        continue
      }
      const accumulator = getProductProfitAccumulator(line.productId, productsById, accumulators)
      if (line.type === 'product') addProductLineProfit(line, accumulator)
      else addPresentationLineProfit(line, accumulator, lotsById, movementsById)
    }
  }

  return accumulators
}

function getProductProfitAccumulator(
  productId: Id,
  productsById: Map<Id, Product>,
  accumulators: Map<Id, ProductProfitAccumulator>,
): ProductProfitAccumulator {
  const existing = accumulators.get(productId)
  if (existing) return existing

  const accumulator: ProductProfitAccumulator = {
    productId,
    productName: productsById.get(productId)?.name ?? '',
    unitsSold: 0,
    revenueCents: 0,
    costCents: 0,
  }
  accumulators.set(productId, accumulator)
  return accumulator
}

function addProductLineProfit(
  line: Extract<Sale['lines'][number], { type: 'product' }>,
  accumulator: ProductProfitAccumulator,
): void {
  accumulator.unitsSold += line.quantity
  accumulator.revenueCents += line.quantity * line.unitPriceCents
  // R-07: el costo de la venta es el costo del lote del que salió.
  accumulator.costCents += line.quantity * line.unitCostCents
}

function addPresentationLineProfit(
  line: Extract<Sale['lines'][number], { type: 'presentation' }>,
  accumulator: ProductProfitAccumulator,
  lotsById: Map<Id, Lot>,
  movementsById: Map<Id, StockMovement>,
): void {
  accumulator.unitsSold += line.quantity * line.unitsPerPresentation
  accumulator.revenueCents += line.quantity * line.unitPriceCents
  for (const movementId of line.stockMovementIds) {
    const movement = movementsById.get(movementId)
    if (movement?.type !== 'sale') continue
    const lot = lotsById.get(movement.lotId)
    if (lot) accumulator.costCents += movement.quantity * lot.unitCostCents
  }
}

function addComboLineProfit(
  line: Extract<Sale['lines'][number], { type: 'combo' }>,
  accumulators: Map<Id, ProductProfitAccumulator>,
  productsById: Map<Id, Product>,
  lotsById: Map<Id, Lot>,
  movementsById: Map<Id, StockMovement>,
): void {
  const revenueShares = allocateComboRevenue(line.unitPriceCents, line.components, productsById)
  line.components.forEach((component, index) => {
    const accumulator = getProductProfitAccumulator(component.productId, productsById, accumulators)
    accumulator.unitsSold += component.quantity * line.quantity
    accumulator.revenueCents += (revenueShares[index] ?? 0) * line.quantity
  })

  for (const movementId of line.stockMovementIds) {
    const movement = movementsById.get(movementId)
    if (movement?.type !== 'sale') continue
    const lot = lotsById.get(movement.lotId)
    if (!lot) continue
    const accumulator = getProductProfitAccumulator(movement.productId, productsById, accumulators)
    accumulator.costCents += movement.quantity * lot.unitCostCents
  }
}

function allocateComboRevenue(
  comboPriceCents: Cents,
  components: Extract<Sale['lines'][number], { type: 'combo' }>['components'],
  productsById: Map<Id, Product>,
): Cents[] {
  const weights = components.map((component) => {
    const normalPrice = component.normalUnitPriceCents ?? productsById.get(component.productId)?.priceCents ?? 0
    return BigInt(component.quantity) * BigInt(normalPrice)
  })
  const totalWeight = weights.reduce((total, weight) => total + weight, 0n)
  if (totalWeight === 0n) return components.map(() => 0)

  const shares = weights.map((weight) => Number((BigInt(comboPriceCents) * weight) / totalWeight))
  let remainingCents = comboPriceCents - shares.reduce((total, share) => total + share, 0)
  const remainderOrder = weights
    .map((weight, index) => ({ index, remainder: (BigInt(comboPriceCents) * weight) % totalWeight }))
    .sort((left, right) => left.remainder === right.remainder
      ? left.index - right.index
      : left.remainder > right.remainder ? -1 : 1)

  for (const item of remainderOrder) {
    if (remainingCents === 0) break
    shares[item.index] = (shares[item.index] ?? 0) + 1
    remainingCents -= 1
  }
  return shares
}

function computeStockByLot(movements: readonly StockMovement[]): Map<Id, number> {
  const stockByLot = new Map<Id, number>()

  for (const movement of movements) {
    const current = stockByLot.get(movement.lotId) ?? 0
    let delta = 0
    switch (movement.type) {
      case 'receipt':
        delta = movement.quantity
        break
      case 'sale':
        delta = -movement.quantity
        break
      case 'waste':
        delta = -movement.quantity
        break
      case 'adjustment':
        delta = movement.delta
        break
    }
    stockByLot.set(movement.lotId, current + delta)
  }

  return stockByLot
}

function filterWastesInPeriod(
  movements: readonly StockMovement[],
  productsById: Map<Id, Product>,
  from: IsoDate,
  to: IsoDate,
): WasteReportEntry[] {
  const wastes: WasteReportEntry[] = []

  for (const movement of movements) {
    if (movement.type !== 'waste') continue

    const occurredDate = dateInLaPaz(movement.occurredAt)
    if (occurredDate < from || occurredDate > to) continue

    const product = productsById.get(movement.productId)
    wastes.push({
      movementId: movement.id,
      productId: movement.productId,
      productName: product?.name ?? '',
      lotId: movement.lotId,
      quantity: movement.quantity,
      reason: movement.reason,
      lossCents: movement.lossCents,
      occurredAt: movement.occurredAt,
    })
  }

  wastes.sort((left, right) => left.occurredAt.localeCompare(right.occurredAt))
  return wastes
}

function filterExpiringLotsInPeriod(
  lots: readonly Lot[],
  productsById: Map<Id, Product>,
  stockByLot: Map<Id, number>,
  from: IsoDate,
  to: IsoDate,
  today: IsoDate,
): ExpiringLot[] {
  const expiringLots: ExpiringLot[] = []

  for (const lot of lots) {
    const stock = stockByLot.get(lot.id) ?? 0
    if (stock <= 0) continue
    if (lot.expiryDate < from || lot.expiryDate > to) continue

    const product = productsById.get(lot.productId)
    if (!product) continue

    expiringLots.push({
      lotId: lot.id,
      productId: lot.productId,
      productName: product.name,
      expiryDate: lot.expiryDate,
      daysLeft: daysBetween(today, lot.expiryDate),
      unitCostCents: lot.unitCostCents,
    })
  }

  expiringLots.sort(
    (left, right) =>
      left.daysLeft - right.daysLeft ||
      left.productName.localeCompare(right.productName) ||
      left.lotId.localeCompare(right.lotId),
  )
  return expiringLots
}

function sumBy<T>(items: readonly T[], valueOf: (item: T) => number): Cents {
  let total = 0
  for (const item of items) total += valueOf(item)
  return total
}

/**
 * Día del evento en La Paz. Los eventos se guardan en UTC, pero el negocio
 * cierra de noche: una venta de las 22:00 en La Paz ya es el día siguiente en
 * UTC y no debe caer en el reporte equivocado.
 */
function dateInLaPaz(isoDateTime: IsoDateTime): IsoDate {
  return todayInLaPaz(new Date(isoDateTime))
}

function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((dateToUtcMs(to) - dateToUtcMs(from)) / MILLISECONDS_PER_DAY)
}

function dateToUtcMs(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number)
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)
}

type UserInfo = { id: Id; name: string; role: string; active: boolean }


