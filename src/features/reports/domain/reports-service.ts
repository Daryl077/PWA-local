import type { AppError, Cents, Id, IsoDate, IsoDateTime, Result } from '../../../contracts/common'
import type { CashExpense, CashSession, Customer, CustomerPayment, Product, Sale, StockMovement } from '../../../contracts/entities'
import type {
  Action,
  AuthService,
  CustomerReceivable,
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

    const [sales, products] = await Promise.all([
      this.deps.storage.repositories.sales.list(),
      this.deps.storage.repositories.products.list(),
    ])

    const productsById = new Map(products.map((product) => [product.id, product]))
    const accumulators = accumulateProductProfits(sales, productsById, from, to)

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

  async getReceivables(today: IsoDate): Promise<Result<CustomerReceivable[]>> {
    const permissionError = this.checkPermission()
    if (permissionError) return { ok: false, error: permissionError }

    const [customers, sales, payments] = await Promise.all([
      this.deps.storage.repositories.customers.list(),
      this.deps.storage.repositories.sales.list(),
      this.deps.storage.repositories.customerPayments.list(),
    ])
    const receivables = customers
      .map((customer) => calculateCustomerReceivable(customer, sales, payments, today))
      .filter((receivable) => receivable.outstandingCents > 0)
      .sort((left, right) => left.customerName.localeCompare(right.customerName, 'es'))

    return { ok: true, value: receivables }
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

function calculateCustomerReceivable(
  customer: Customer,
  sales: Sale[],
  payments: CustomerPayment[],
  today: IsoDate,
): CustomerReceivable {
  const creditSales = sales
    .filter((sale): sale is CreditSale => isCustomerCreditSale(sale, customer.id))
    .sort(sortByOldestDueDate)
  let unappliedPaymentsCents = payments
    .filter((payment) => payment.customerId === customer.id)
    .reduce((total, payment) => total + payment.amountCents, 0)
  const aging = emptyReceivableAging()

  for (const sale of creditSales) {
    const paymentForSaleCents = Math.min(sale.totalCents, unappliedPaymentsCents)
    unappliedPaymentsCents -= paymentForSaleCents
    addToAging(aging, sale.payment.dueDate, today, sale.totalCents - paymentForSaleCents)
  }

  const outstandingCents = Object.values(aging).reduce((total, amount) => total + amount, 0)
  return { customerId: customer.id, customerName: customer.name, outstandingCents, aging }
}

type CreditSale = Sale & { payment: Extract<Sale['payment'], { type: 'credit' }> }

function isCustomerCreditSale(sale: Sale, customerId: Id): sale is CreditSale {
  return sale.payment.type === 'credit' && sale.payment.customerId === customerId
}

function sortByOldestDueDate(left: CreditSale, right: CreditSale): number {
  return (
    left.payment.dueDate.localeCompare(right.payment.dueDate) ||
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id)
  )
}

function emptyReceivableAging(): CustomerReceivable['aging'] {
  return { days0To30Cents: 0, days31To60Cents: 0, days61To90Cents: 0, over90DaysCents: 0 }
}

function addToAging(
  aging: CustomerReceivable['aging'],
  dueDate: IsoDate,
  today: IsoDate,
  outstandingCents: Cents,
): void {
  if (outstandingCents <= 0) return
  const daysPastDue = Math.max(0, daysBetween(dueDate, today))
  if (daysPastDue <= 30) aging.days0To30Cents += outstandingCents
  else if (daysPastDue <= 60) aging.days31To60Cents += outstandingCents
  else if (daysPastDue <= 90) aging.days61To90Cents += outstandingCents
  else aging.over90DaysCents += outstandingCents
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
  from: IsoDate,
  to: IsoDate,
): Map<Id, ProductProfitAccumulator> {
  const accumulators = new Map<Id, ProductProfitAccumulator>()

  for (const sale of sales) {
    const saleDate = dateInLaPaz(sale.createdAt)
    if (saleDate < from || saleDate > to) continue

    for (const line of sale.lines) {
      let accumulator = accumulators.get(line.productId)
      if (!accumulator) {
        const product = productsById.get(line.productId)
        accumulator = {
          productId: line.productId,
          productName: product?.name ?? '',
          unitsSold: 0,
          revenueCents: 0,
          costCents: 0,
        }
        accumulators.set(line.productId, accumulator)
      }

      accumulator.unitsSold += line.quantity
      accumulator.revenueCents += line.quantity * line.unitPriceCents
      // R-07: el costo de la venta es el costo del lote del que salió.
      accumulator.costCents += line.quantity * line.unitCostCents
    }
  }

  return accumulators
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

type Lot = {
  id: Id
  productId: Id
  expiryDate: IsoDate
  unitCostCents: Cents
}



