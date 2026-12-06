import type { Cents, Id, IsoDate } from '../../../contracts/common'
import type { Purchase, Supplier } from '../../../contracts/entities'

export type CreditAlertStatus = 'overdue' | 'due_soon' | 'current' | 'paid'

export type CreditPurchaseSummary = {
  purchaseId: Id
  supplierId: Id
  supplierName?: string
  totalCents: Cents
  paidCents: Cents
  balanceCents: Cents
  dueDate?: IsoDate
  daysUntilDue?: number
  status: CreditAlertStatus
  createdAt: string
}

export type CreditAlertsSummary = {
  overdueCount: number
  dueSoonCount: number
  currentCount: number
  paidCount: number
  totalPendingCents: Cents
  items: CreditPurchaseSummary[]
}

const DEFAULT_ALERT_DAYS = 7
const MS_PER_DAY = 24 * 60 * 60 * 1000

const STATUS_PRIORITY: Record<CreditAlertStatus, number> = {
  overdue: 1,
  due_soon: 2,
  current: 3,
  paid: 4,
}

/**
 * Calcula la diferencia en días enteros entre dos fechas ISO (toIsoDate - fromIsoDate).
 * Positivo si toIsoDate es posterior a fromIsoDate.
 */
export function daysBetween(fromIsoDate: IsoDate, toIsoDate: IsoDate): number {
  const fromMs = Date.parse(`${fromIsoDate}T00:00:00Z`)
  const toMs = Date.parse(`${toIsoDate}T00:00:00Z`)
  return Math.round((toMs - fromMs) / MS_PER_DAY)
}

/**
 * Determina el estado de un crédito considerando saldo, fecha de vencimiento y fecha de referencia.
 */
export function getCreditStatus(
  dueDate: IsoDate | undefined,
  balanceCents: Cents,
  today: IsoDate,
  alertDays = DEFAULT_ALERT_DAYS,
): CreditAlertStatus {
  if (balanceCents <= 0) {
    return 'paid'
  }

  if (!dueDate) {
    return 'current'
  }

  const days = daysBetween(today, dueDate)
  if (days < 0) {
    return 'overdue'
  }
  if (days <= alertDays) {
    return 'due_soon'
  }
  return 'current'
}

function buildCreditItem(
  p: Purchase,
  today: IsoDate,
  supplierMap: Map<Id, string>,
  alertDays: number,
): CreditPurchaseSummary {
  const balanceCents = Math.max(0, p.totalCents - p.paidCents)
  const daysUntilDue = p.dueDate ? daysBetween(today, p.dueDate) : undefined
  const status = getCreditStatus(p.dueDate, balanceCents, today, alertDays)

  return {
    purchaseId: p.id,
    supplierId: p.supplierId,
    supplierName: supplierMap.get(p.supplierId),
    totalCents: p.totalCents,
    paidCents: p.paidCents,
    balanceCents,
    dueDate: p.dueDate,
    daysUntilDue,
    status,
    createdAt: p.createdAt,
  }
}

function compareCreditItems(a: CreditPurchaseSummary, b: CreditPurchaseSummary): number {
  const pA = STATUS_PRIORITY[a.status]
  const pB = STATUS_PRIORITY[b.status]
  if (pA !== pB) return pA - pB
  if (a.daysUntilDue !== undefined && b.daysUntilDue !== undefined) {
    return a.daysUntilDue - b.daysUntilDue
  }
  return b.createdAt.localeCompare(a.createdAt)
}

/**
 * Analiza un conjunto de compras a crédito y genera el resumen de alertas y saldos.
 */
export function analyzeCreditPurchases(
  purchases: Purchase[],
  today: IsoDate,
  suppliers: Supplier[] = [],
  alertDays = DEFAULT_ALERT_DAYS,
): CreditAlertsSummary {
  const supplierMap = new Map<Id, string>(suppliers.map((s) => [s.id, s.name]))
  const creditPurchases = purchases.filter((p) => p.paymentTerm === 'credit')
  const items = creditPurchases.map((p) => buildCreditItem(p, today, supplierMap, alertDays))

  const overdueCount = items.filter((i) => i.status === 'overdue').length
  const dueSoonCount = items.filter((i) => i.status === 'due_soon').length
  const currentCount = items.filter((i) => i.status === 'current').length
  const paidCount = items.filter((i) => i.status === 'paid').length
  const totalPendingCents = items.reduce((sum, i) => sum + i.balanceCents, 0)

  items.sort(compareCreditItems)

  return {
    overdueCount,
    dueSoonCount,
    currentCount,
    paidCount,
    totalPendingCents,
    items,
  }
}
