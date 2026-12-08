import { z } from 'zod'

import type { AppError, Id, IsoDateTime, Result } from '../../../contracts/common'
import type { Customer, CustomerPayment, Sale } from '../../../contracts/entities'
import type {
  AuthService,
  CustomerOption,
  CustomersService,
  NewCustomerPayment,
} from '../../../contracts/services'
import type { Storage } from '../../../contracts/storage'
import { formatCents } from './money'

export type CustomersServiceOptions = {
  newId?: () => Id
  now?: () => IsoDateTime
}

const newCustomerPaymentSchema = z.discriminatedUnion('method', [
  z.object({
    customerId: z.string().trim().min(1),
    amountCents: z.number().int().positive(),
    method: z.literal('cash'),
  }),
  z.object({
    customerId: z.string().trim().min(1),
    amountCents: z.number().int().positive(),
    method: z.literal('qr'),
    receiptConfirmed: z.literal(true),
  }),
])

const customerInputSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio.'),
  phone: z.string().trim(),
  creditLimitCents: z.number().int().nonnegative('El límite no puede ser negativo.'),
  creditDays: z.number().int().positive('El plazo debe ser mayor que cero.').default(15),
  active: z.boolean().default(true),
})

const customerUpdateSchema = customerInputSchema.partial().extend({
  id: z.string().trim().min(1, 'El identificador no puede estar vacío.'),
})

export class CustomersServiceImpl implements CustomersService {
  private readonly newId: () => Id
  private readonly now: () => IsoDateTime

  constructor(
    private readonly storage: Storage,
    private readonly auth: AuthService,
    options: CustomersServiceOptions = {},
  ) {
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID())
    this.now = options.now ?? (() => new Date().toISOString())
  }

  async listCustomers(): Promise<Customer[]> {
    if (!this.auth.can('manage_purchases')) return []

    const customers = await this.storage.repositories.customers.list()
    return customers.sort((left, right) => left.name.localeCompare(right.name, 'es'))
  }

  async listCustomerOptions(): Promise<CustomerOption[]> {
    if (!this.auth.can('view_stock')) return []

    const [customers, sales, payments] = await Promise.all([
      this.storage.repositories.customers.list(),
      this.storage.repositories.sales.list(),
      this.storage.repositories.customerPayments.list(),
    ])
    const activeCustomers = customers.filter((customer) => customer.active)

    return activeCustomers
      .map((customer) => ({
        id: customer.id,
        name: customer.name,
        availableCreditCents: calculateAvailableCredit(customer, sales, payments),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'es'))
  }

  async createCustomer(input: {
    name: string
    phone: string
    creditLimitCents: number
    creditDays?: number
    active?: boolean
  }): Promise<Result<Customer>> {
    if (!this.auth.can('manage_purchases')) return { ok: false, error: notAuthorizedError() }

    const parsed = customerInputSchema.safeParse(input)
    if (!parsed.success) return { ok: false, error: invalidCustomerError(parsed.error.issues[0]?.message) }

    const customer: Customer = { id: this.newId(), ...parsed.data }
    await this.storage.repositories.customers.put(customer)
    return { ok: true, value: customer }
  }

  async updateCustomer(input: {
    id: Id
    name?: string
    phone?: string
    creditLimitCents?: number
    creditDays?: number
    active?: boolean
  }): Promise<Result<Customer>> {
    if (!this.auth.can('manage_purchases')) return { ok: false, error: notAuthorizedError() }

    const parsed = customerUpdateSchema.safeParse(input)
    if (!parsed.success) return { ok: false, error: invalidCustomerError(parsed.error.issues[0]?.message) }

    const existing = await this.storage.repositories.customers.get(parsed.data.id)
    if (!existing) return { ok: false, error: customerNotFoundError(parsed.data.id) }

    const updated = customerInputSchema.safeParse({ ...existing, ...parsed.data })
    if (!updated.success) return { ok: false, error: invalidCustomerError(updated.error.issues[0]?.message) }

    const customer: Customer = { id: existing.id, ...updated.data }
    await this.storage.repositories.customers.put(customer)
    return { ok: true, value: customer }
  }

  async registerPayment(input: NewCustomerPayment): Promise<Result<CustomerPayment>> {
    const parsed = newCustomerPaymentSchema.safeParse(input)
    if (!parsed.success) return { ok: false, error: invalidPaymentError() }

    const user = this.auth.currentUser()
    if (!user || !this.auth.can('sell')) return { ok: false, error: paymentNotAuthorizedError() }

    return this.storage.transaction(async (repositories) => {
      if (parsed.data.method === 'cash') {
        const sessions = await repositories.cashSessions.list()
        const hasOpenSession = sessions.some(
          (session) => session.sellerId === user.id && session.closedAt === undefined,
        )
        if (!hasOpenSession) return { ok: false, error: noOpenCashSessionError() }
      }

      const customer = await repositories.customers.get(parsed.data.customerId)
      if (!customer) return { ok: false, error: paymentCustomerNotFoundError(parsed.data.customerId) }

      const [sales, payments] = await Promise.all([
        repositories.sales.list(),
        repositories.customerPayments.list(),
      ])
      const outstandingCents = calculateOutstandingCredit(customer.id, sales, payments)
      if (parsed.data.amountCents > outstandingCents) {
        return { ok: false, error: paymentExceedsBalanceError(outstandingCents) }
      }

      const payment: CustomerPayment = {
        id: this.newId(),
        customerId: customer.id,
        amountCents: parsed.data.amountCents,
        method: parsed.data.method,
        paidAt: this.now(),
        userId: user.id,
      }
      await repositories.customerPayments.add(payment)
      return { ok: true, value: payment }
    })
  }
}

function calculateOutstandingCredit(customerId: Id, sales: Sale[], payments: CustomerPayment[]): number {
  const creditSalesCents = sales
    .filter((sale) => sale.payment.type === 'credit' && sale.payment.customerId === customerId)
    .reduce((total, sale) => total + sale.totalCents, 0)
  const paidCents = payments
    .filter((payment) => payment.customerId === customerId)
    .reduce((total, payment) => total + payment.amountCents, 0)
  return Math.max(0, creditSalesCents - paidCents)
}

function calculateAvailableCredit(
  customer: Customer,
  sales: Awaited<ReturnType<Storage['repositories']['sales']['list']>>,
  payments: Awaited<ReturnType<Storage['repositories']['customerPayments']['list']>>,
): number {
  const creditSalesCents = sales
    .filter((sale) => sale.payment.type === 'credit' && sale.payment.customerId === customer.id)
    .reduce((total, sale) => total + sale.totalCents, 0)
  const paidCents = payments
    .filter((payment) => payment.customerId === customer.id)
    .reduce((total, payment) => total + payment.amountCents, 0)
  const outstandingCents = Math.max(0, creditSalesCents - paidCents)

  return Math.max(0, customer.creditLimitCents - outstandingCents)
}

function notAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo administrar clientes.',
    why: 'Tu usuario no tiene permiso para esta operación.',
    how: 'Pide al Dueño que administre los clientes.',
  }
}

function invalidCustomerError(why = 'Los datos del cliente no son válidos.'): AppError {
  return {
    code: 'INVALID_CUSTOMER',
    what: 'No se pudo guardar el cliente.',
    why,
    how: 'Revisa el nombre, el límite y el plazo de crédito.',
  }
}

function customerNotFoundError(id: Id): AppError {
  return {
    code: 'CUSTOMER_NOT_FOUND',
    what: 'No se pudo actualizar el cliente.',
    why: `No existe un cliente con identificador ${id}.`,
    how: 'Actualiza la lista de clientes e inténtalo de nuevo.',
  }
}

function paymentCustomerNotFoundError(id: Id): AppError {
  return {
    code: 'CUSTOMER_NOT_FOUND',
    what: 'No se pudo registrar el abono.',
    why: `No existe un cliente con identificador ${id}.`,
    how: 'Actualiza la lista de clientes e inténtalo de nuevo.',
  }
}

function paymentNotAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo registrar el abono.',
    why: 'Tu usuario no tiene permiso para recibir pagos de clientes.',
    how: 'Inicia sesión con un usuario autorizado para vender.',
  }
}

function invalidPaymentError(): AppError {
  return {
    code: 'INVALID_CUSTOMER_PAYMENT',
    what: 'No se pudo registrar el abono.',
    why: 'El cliente, el monto o la confirmación del QR no son válidos.',
    how: 'Revisa el cliente, ingresa un monto entero mayor que cero y confirma el comprobante QR.',
  }
}

function noOpenCashSessionError(): AppError {
  return {
    code: 'NO_OPEN_CASH_SESSION',
    what: 'No se pudo recibir el abono en efectivo.',
    why: 'No tienes una caja abierta para este turno.',
    how: 'Abre tu caja y vuelve a registrar el abono.',
  }
}

function paymentExceedsBalanceError(balanceCents: number): AppError {
  return {
    code: 'PAYMENT_EXCEEDS_BALANCE',
    what: 'No se pudo registrar el abono.',
    why: `El abono supera el saldo pendiente de ${formatCents(balanceCents)}.`,
    how: 'Ingresa un monto menor o igual al saldo pendiente.',
  }
}
