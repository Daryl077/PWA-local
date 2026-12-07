import { z } from 'zod'

import type { AppError, Id, Result } from '../../../contracts/common'
import type { Customer } from '../../../contracts/entities'
import type { AuthService, CustomerOption, CustomersService } from '../../../contracts/services'
import type { Storage } from '../../../contracts/storage'

export type CustomersServiceOptions = {
  newId?: () => Id
}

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

  constructor(
    private readonly storage: Storage,
    private readonly auth: AuthService,
    options: CustomersServiceOptions = {},
  ) {
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID())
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
