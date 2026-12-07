import type { Cents, Id, IsoDate, IsoDateTime, Result } from '../../contracts/common'
import type { Customer, CustomerPayment, Payment, Sale, SaleLine } from '../../contracts/entities'
import type { NewSale, SalesService } from '../../contracts/services'
import { resolvePayment } from './domain/sales-service'

/** Opciones para precargar ventas y precios en el fake de otros módulos. */
export type SalesFakeOptions = {
  initialSales?: Sale[]
  initialCustomers?: Customer[]
  initialCustomerPayments?: CustomerPayment[]
  pricesByProductId?: Record<Id, Cents>
  cashSessionId?: Id
  hasOpenCashSession?: boolean
  now?: () => IsoDateTime
}

/**
 * Versión en memoria de SalesService para las pruebas de otros módulos.
 * Repite el mismo contrato: idempotencia por `id`, cobro cash/qr/crédito y filtros de
 * `listSales`, sin depender de Dexie ni del inventario real.
 */
export function createSalesFake(options: SalesFakeOptions = {}): SalesService {
  const sales: Sale[] = [...(options.initialSales ?? [])]
  const customers = [...(options.initialCustomers ?? [])]
  const customerPayments = [...(options.initialCustomerPayments ?? [])]
  const prices = options.pricesByProductId ?? {}
  const cashSessionId = options.cashSessionId ?? 'fake-cash-session'
  const hasOpenCashSession = options.hasOpenCashSession ?? true
  const now = options.now ?? (() => new Date().toISOString())

  function findSale(id: Id): Sale | undefined {
    return sales.find((sale) => sale.id === id)
  }

  return {
    async registerSale(input: NewSale, today: IsoDate): Promise<Result<Sale>> {
      const existing = findSale(input.id)
      if (existing) return { ok: true, value: existing }

      if (!hasOpenCashSession) {
        return { ok: false, error: noOpenCashSessionError() }
      }

      if (input.lines.length === 0) {
        return { ok: false, error: emptySaleError() }
      }

      const lines: SaleLine[] = input.lines.map((line) => ({
        productId: line.productId,
        lotId: `fake-lot-${line.productId}`,
        quantity: line.quantity,
        unitPriceCents: prices[line.productId] ?? 0,
        unitCostCents: 0,
      }))
      const totalCents = lines.reduce(
        (total, line) => total + line.quantity * line.unitPriceCents,
        0,
      )

      const payment = resolveFakePayment(input.payment, totalCents, today, customers, customerPayments, sales)
      if (!payment.ok) return payment

      const sale: Sale = {
        id: input.id,
        cashSessionId,
        sellerId: input.sellerId,
        lines,
        totalCents,
        payment: payment.value,
        createdAt: now(),
      }
      sales.push(sale)

      return { ok: true, value: sale }
    },

    async listSales(
      filter: {
        cashSessionId?: Id
        from?: IsoDateTime
        to?: IsoDateTime
      } = {},
    ): Promise<Sale[]> {
      const { cashSessionId: sessionId, from, to } = filter

      return sales
        .filter((sale) => sessionId === undefined || sale.cashSessionId === sessionId)
        .filter((sale) => from === undefined || sale.createdAt >= from)
        .filter((sale) => to === undefined || sale.createdAt <= to)
        .sort(
          (left, right) =>
            left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
        )
    },
  }
}

function resolveFakePayment(
  input: NewSale['payment'],
  totalCents: Cents,
  today: IsoDate,
  customers: Customer[],
  customerPayments: CustomerPayment[],
  sales: Sale[],
): Result<Payment> {
  if (input.type !== 'credit') return resolvePayment(input, totalCents)

  const customer = customers.find((item) => item.id === input.customerId)
  if (!customer) {
    return { ok: false, error: creditError('CUSTOMER_NOT_FOUND', 'El cliente no existe.') }
  }
  if (!customer.active) {
    return { ok: false, error: creditError('CUSTOMER_INACTIVE', 'El cliente está inactivo.') }
  }

  const balanceCents = sales
    .filter((sale) => sale.payment.type === 'credit' && sale.payment.customerId === customer.id)
    .reduce((sum, sale) => sum + sale.totalCents, 0)
    - customerPayments
      .filter((payment) => payment.customerId === customer.id)
      .reduce((sum, payment) => sum + payment.amountCents, 0)
  const availableCents = Math.max(0, customer.creditLimitCents - Math.max(0, balanceCents))
  if (totalCents > availableCents) {
    return { ok: false, error: creditError('CREDIT_LIMIT_EXCEEDED', 'Se superó el crédito disponible.') }
  }

  const due = new Date(`${today}T00:00:00.000Z`)
  due.setUTCDate(due.getUTCDate() + customer.creditDays)
  return {
    ok: true,
    value: { type: 'credit', customerId: customer.id, dueDate: due.toISOString().slice(0, 10) },
  }
}

function creditError(code: string, why: string) {
  return {
    code,
    what: 'No se pudo registrar la venta a crédito.',
    why,
    how: 'Revisa el cliente y su crédito disponible.',
  }
}

function noOpenCashSessionError() {
  return {
    code: 'NO_OPEN_CASH_SESSION',
    what: 'No se pudo registrar la venta.',
    why: 'No tienes una caja abierta para este turno.',
    how: 'Abre tu caja y vuelve a intentar la venta.',
  }
}

function emptySaleError() {
  return {
    code: 'INVALID_SALE',
    what: 'No se pudo registrar la venta.',
    why: 'La venta no tiene productos.',
    how: 'Agrega al menos un producto antes de cobrar.',
  }
}
