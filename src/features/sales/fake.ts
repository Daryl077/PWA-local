import type { Cents, Id, IsoDate, IsoDateTime, Result } from '../../contracts/common'
import type { Customer, CustomerPayment, Payment, Sale, SaleLine } from '../../contracts/entities'
import type { Action, CustomerOption, CustomersService, NewSale, SalesService } from '../../contracts/services'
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

export type CustomersFakeOptions = {
  initialCustomers?: Customer[]
  initialSales?: Sale[]
  initialCustomerPayments?: CustomerPayment[]
  can?: (action: Action) => boolean
  newId?: () => Id
  now?: () => IsoDateTime
  hasOpenCashSession?: boolean
}

/** Versión en memoria de CustomersService, con los mismos permisos y saldos del dominio. */
export function createCustomersFake(options: CustomersFakeOptions = {}): CustomersService {
  const customers = [...(options.initialCustomers ?? [])]
  const sales = options.initialSales ?? []
  const payments = [...(options.initialCustomerPayments ?? [])]
  const can = options.can ?? (() => true)
  const newId = options.newId ?? (() => globalThis.crypto.randomUUID())
  const now = options.now ?? (() => new Date().toISOString())
  const hasOpenCashSession = options.hasOpenCashSession ?? true

  return {
    async listCustomers(): Promise<Customer[]> {
      if (!can('manage_purchases')) return []
      return customers.slice().sort((left, right) => left.name.localeCompare(right.name, 'es'))
    },

    async listCustomerOptions(): Promise<CustomerOption[]> {
      if (!can('view_stock')) return []
      return customers
        .filter((customer) => customer.active)
        .map((customer) => ({
          id: customer.id,
          name: customer.name,
          availableCreditCents: fakeAvailableCredit(customer, sales, payments),
        }))
        .sort((left, right) => left.name.localeCompare(right.name, 'es'))
    },

    async createCustomer(input): Promise<Result<Customer>> {
      if (!can('manage_purchases')) return { ok: false, error: fakeNotAuthorizedError() }
      const customer: Customer = {
        id: newId(),
        name: input.name.trim(),
        phone: input.phone.trim(),
        creditLimitCents: input.creditLimitCents,
        creditDays: input.creditDays ?? 15,
        active: input.active ?? true,
      }
      customers.push(customer)
      return { ok: true, value: customer }
    },

    async updateCustomer(input): Promise<Result<Customer>> {
      if (!can('manage_purchases')) return { ok: false, error: fakeNotAuthorizedError() }
      const index = customers.findIndex((customer) => customer.id === input.id)
      const existing = customers[index]
      if (!existing) return { ok: false, error: fakeCustomerNotFoundError(input.id) }
      const customer: Customer = {
        ...existing,
        ...input,
        name: input.name?.trim() ?? existing.name,
        phone: input.phone?.trim() ?? existing.phone,
      }
      customers[index] = customer
      return { ok: true, value: customer }
    },

    async registerPayment(input): Promise<Result<CustomerPayment>> {
      if (!can('sell')) return { ok: false, error: fakeNotAuthorizedError() }
      if (input.method === 'cash' && !hasOpenCashSession) {
        return { ok: false, error: fakeNoOpenCashSessionError() }
      }
      if (input.method === 'qr' && input.receiptConfirmed !== true) {
        return { ok: false, error: fakeUnconfirmedQrError() }
      }

      const customer = customers.find((item) => item.id === input.customerId)
      if (!customer) return { ok: false, error: fakePaymentError('CUSTOMER_NOT_FOUND') }
      if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
        return { ok: false, error: fakePaymentError('INVALID_CUSTOMER_PAYMENT') }
      }

      const outstandingCents = fakeOutstandingCredit(customer, sales, payments)
      if (input.amountCents > outstandingCents) {
        return { ok: false, error: fakePaymentError('PAYMENT_EXCEEDS_BALANCE') }
      }

      const payment: CustomerPayment = {
        id: newId(),
        customerId: input.customerId,
        amountCents: input.amountCents,
        method: input.method,
        paidAt: now(),
        userId: 'fake-user',
      }
      payments.push(payment)
      return { ok: true, value: payment }
    },
  }
}

function fakeAvailableCredit(customer: Customer, sales: Sale[], payments: CustomerPayment[]): Cents {
  return Math.max(0, customer.creditLimitCents - fakeOutstandingCredit(customer, sales, payments))
}

function fakeOutstandingCredit(customer: Customer, sales: Sale[], payments: CustomerPayment[]): Cents {
  const creditSalesCents = sales
    .filter((sale) => sale.payment.type === 'credit' && sale.payment.customerId === customer.id)
    .reduce((total, sale) => total + sale.totalCents, 0)
  const paidCents = payments
    .filter((payment) => payment.customerId === customer.id)
    .reduce((total, payment) => total + payment.amountCents, 0)
  return Math.max(0, creditSalesCents - paidCents)
}

function fakePaymentError(code: string) {
  return {
    code,
    what: 'No se pudo registrar el abono.',
    why: 'El cliente no existe, el monto no es válido o supera el saldo pendiente.',
    how: 'Revisa el saldo y registra un monto menor o igual al adeudado.',
  }
}

function fakeNoOpenCashSessionError() {
  return {
    code: 'NO_OPEN_CASH_SESSION',
    what: 'No se pudo recibir el abono en efectivo.',
    why: 'No tienes una caja abierta para este turno.',
    how: 'Abre tu caja y vuelve a registrar el abono.',
  }
}

function fakeUnconfirmedQrError() {
  return {
    code: 'QR_NOT_CONFIRMED',
    what: 'No se pudo registrar el abono por QR.',
    why: 'No se confirmó el comprobante del pago.',
    how: 'Verifica el comprobante y confirma el pago antes de continuar.',
  }
}

function fakeNotAuthorizedError() {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo administrar clientes.',
    why: 'Tu usuario no tiene permiso para esta operación.',
    how: 'Pide al Dueño que administre los clientes.',
  }
}

function fakeCustomerNotFoundError(id: Id) {
  return {
    code: 'CUSTOMER_NOT_FOUND',
    what: 'No se pudo actualizar el cliente.',
    why: `No existe un cliente con identificador ${id}.`,
    how: 'Actualiza la lista de clientes e inténtalo de nuevo.',
  }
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
