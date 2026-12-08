import { z } from 'zod'

import type { AppError, Cents, Id, IsoDate, IsoDateTime, Result } from '../../../contracts/common'
import type { Payment, Sale, SaleLine, StockMovement } from '../../../contracts/entities'
import type {
  AuthService,
  CashService,
  LotAllocation,
  NewSale,
  SalesService,
} from '../../../contracts/services'
import type { Repositories, Storage } from '../../../contracts/storage'
import { formatCents } from './money'

/** Reloj e identificadores inyectables para que las pruebas sean deterministas. */
export type SalesServiceOptions = {
  now?: () => IsoDateTime
  newId?: () => Id
}

/** Partes del contrato que necesita una venta: lotes PEPS y la caja del turno. */
export type SalesServiceInventory = {
  allocateForSaleFromTx(
    repositories: Pick<Repositories, 'lots' | 'stockMovements'>,
    productId: Id,
    quantity: number,
    today: IsoDate,
  ): Promise<Result<LotAllocation[]>>
}
export type SalesServiceCash = Pick<CashService, 'getOpenSession'>
const MAX_LINE_QUANTITY = 10_000

class SaleTransactionFailure extends Error {
  constructor(readonly appError: AppError) {
    super(appError.what)
  }
}

const nonEmptyId = z.string().trim().min(1, 'El identificador no puede estar vacío.')

const saleLineSchema = z.object({
  productId: nonEmptyId,
  quantity: z
    .number()
    .int('La cantidad debe ser un entero.')
    .positive('La cantidad debe ser mayor que cero.')
    .max(MAX_LINE_QUANTITY, 'La cantidad por línea no puede superar 10.000 unidades.'),
})

const paymentSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('cash'),
    receivedCents: z
      .number()
      .int('El monto recibido debe ser un entero en centavos.')
      .nonnegative('El monto recibido no puede ser negativo.'),
  }),
  z.object({
    type: z.literal('qr'),
    receiptConfirmed: z.literal(true, 'Debes confirmar el comprobante del QR.'),
  }),
  z.object({ type: z.literal('credit'), customerId: nonEmptyId }),
])

const newSaleSchema = z.object({
  id: nonEmptyId,
  sellerId: nonEmptyId,
  lines: z.array(saleLineSchema).min(1, 'Agrega al menos un producto a la venta.'),
  payment: paymentSchema,
})

/**
 * Ventas reales sobre las interfaces de almacenamiento (RF-POS-01 a RF-POS-04).
 * La venta, sus movimientos de stock y el cobro se guardan en una sola
 * transacción; si la venta ya existe por su `id`, se devuelve sin duplicarla.
 */
export class SalesServiceImpl implements SalesService {
  private readonly now: () => IsoDateTime
  private readonly newId: () => Id

  constructor(
    private readonly storage: Storage,
    private readonly inventory: SalesServiceInventory,
    private readonly cash: SalesServiceCash,
    private readonly auth: AuthService,
    options: SalesServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date().toISOString())
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID())
  }

  /** Historial de ventas con filtros opcionales por turno y rango de fechas. */
  async listSales(
    filter: {
      cashSessionId?: Id
      from?: IsoDateTime
      to?: IsoDateTime
    } = {},
  ): Promise<Sale[]> {
    const sales = await this.storage.repositories.sales.list()
    const { cashSessionId, from, to } = filter

    return sales
      .filter((sale) => cashSessionId === undefined || sale.cashSessionId === cashSessionId)
      .filter((sale) => from === undefined || sale.createdAt >= from)
      .filter((sale) => to === undefined || sale.createdAt <= to)
      .sort(
        (left, right) =>
          left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
      )
  }

  async registerSale(input: NewSale, today: IsoDate): Promise<Result<Sale>> {
    const parsed = newSaleSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: invalidSaleError(parsed.error.issues[0]?.message) }
    }

    const sale = parsed.data
    const currentUser = this.auth.currentUser()
    if (!this.auth.can('sell') || !currentUser) {
      return { ok: false, error: notAuthorizedError() }
    }
    if (sale.sellerId !== currentUser.id) {
      return { ok: false, error: saleIdentityError() }
    }

    try {
      return await this.storage.transaction(async (repositories) => {
        const duplicate = (await repositories.sales.list()).find((existing) => existing.id === sale.id)
        if (duplicate) return { ok: true, value: duplicate }

        const session = await this.cash.getOpenSession(sale.sellerId)
        if (!session) throw new SaleTransactionFailure(noOpenCashSessionError())

        const prepared = await this.prepareLines(sale, today, repositories)
        if (!prepared.ok) throw new SaleTransactionFailure(prepared.error)

        const payment = resolveNewPayment(sale.payment, prepared.value.totalCents, today)
        if (!payment.ok) throw new SaleTransactionFailure(payment.error)

        const pendingSale: Sale = {
          id: sale.id,
          cashSessionId: session.id,
          sellerId: sale.sellerId,
          lines: prepared.value.lines,
          totalCents: prepared.value.totalCents,
          payment: payment.value,
          createdAt: this.now(),
        }

        const validatedPayment = await this.validateCreditPayment(pendingSale, today, repositories)
        if (!validatedPayment.ok) throw new SaleTransactionFailure(validatedPayment.error)
        const savedSale = { ...pendingSale, payment: validatedPayment.value }

        for (const line of savedSale.lines) {
          await repositories.stockMovements.add(this.createSaleMovement(line, savedSale))
        }
        await repositories.sales.add(savedSale)

        return { ok: true, value: savedSale }
      })
    } catch (error) {
      if (error instanceof SaleTransactionFailure) {
        return { ok: false, error: error.appError }
      }
      return { ok: false, error: storageError() }
    }
  }

  /** Convierte cada línea pedida en líneas reales por lote, sin vencidos (R-01, R-02). */
  private async prepareLines(
    sale: NewSale,
    today: IsoDate,
    repositories: Repositories,
  ): Promise<Result<{ lines: SaleLine[]; totalCents: Cents }>> {
    const lines: SaleLine[] = []
    let totalCents = 0
    const mergedLines = mergeSaleLines(sale.lines)
    if (!mergedLines.ok) return mergedLines

    for (const requested of mergedLines.value) {
      const product = await repositories.products.get(requested.productId)
      if (!product) return { ok: false, error: productNotFoundError(requested.productId) }
      if (!product.active) return { ok: false, error: productInactiveError(requested.productId) }

      const allocation = await this.inventory.allocateForSaleFromTx(
        repositories,
        product.id,
        requested.quantity,
        today,
      )
      if (!allocation.ok) return allocation

      for (const assigned of allocation.value) {
        lines.push({
          productId: product.id,
          lotId: assigned.lotId,
          quantity: assigned.quantity,
          unitPriceCents: product.priceCents,
          unitCostCents: assigned.unitCostCents,
        })
        totalCents += assigned.quantity * product.priceCents
      }
    }

    return { ok: true, value: { lines, totalCents } }
  }

  private async validateCreditPayment(
    sale: Sale,
    today: IsoDate,
    repositories: Repositories,
  ): Promise<Result<Payment>> {
    if (sale.payment.type !== 'credit') return { ok: true, value: sale.payment }

    const customer = await repositories.customers.get(sale.payment.customerId)
    if (!customer) return { ok: false, error: customerNotFoundError(sale.payment.customerId) }
    if (!customer.active) return { ok: false, error: customerInactiveError(customer.name) }

    const [sales, payments] = await Promise.all([
      repositories.sales.list(),
      repositories.customerPayments.list(),
    ])
    const creditSalesCents = sales
      .filter((existing) => existing.payment.type === 'credit' && existing.payment.customerId === customer.id)
      .reduce((sum, existing) => sum + existing.totalCents, 0)
    const customerPaymentsCents = payments
      .filter((payment) => payment.customerId === customer.id)
      .reduce((sum, payment) => sum + payment.amountCents, 0)
    const outstandingCents = Math.max(0, creditSalesCents - customerPaymentsCents)
    const availableCents = Math.max(0, customer.creditLimitCents - outstandingCents)
    if (sale.totalCents > availableCents) {
      return { ok: false, error: creditLimitExceededError(availableCents, sale.totalCents) }
    }

    return {
      ok: true,
      value: {
        type: 'credit',
        customerId: customer.id,
        dueDate: addDays(today, customer.creditDays),
      },
    }
  }

  private createSaleMovement(line: SaleLine, sale: Sale): StockMovement {
    return {
      id: this.newId(),
      type: 'sale',
      productId: line.productId,
      lotId: line.lotId,
      quantity: line.quantity,
      saleId: sale.id,
      occurredAt: sale.createdAt,
      userId: sale.sellerId,
    }
  }
}

function mergeSaleLines(lines: NewSale['lines']): Result<NewSale['lines']> {
  const quantities = new Map<Id, number>()
  for (const line of lines) {
    const quantity = (quantities.get(line.productId) ?? 0) + line.quantity
    if (quantity > MAX_LINE_QUANTITY) {
      return {
        ok: false,
        error: invalidSaleError('La cantidad acumulada por producto no puede superar 10.000 unidades.'),
      }
    }
    quantities.set(line.productId, quantity)
  }

  return {
    ok: true,
    value: [...quantities].map(([productId, quantity]) => ({ productId, quantity })),
  }
}

function resolveNewPayment(
  payment: NewSale['payment'],
  totalCents: Cents,
  today: IsoDate,
): Result<Payment> {
  if (payment.type === 'credit') {
    return { ok: true, value: { ...payment, dueDate: today } }
  }
  return resolvePayment(payment, totalCents)
}

/** Valida el cobro y calcula el vuelto en efectivo (R-05). */
export function resolvePayment(
  payment: Exclude<NewSale['payment'], { type: 'credit' }>,
  totalCents: Cents,
): Result<Payment> {
  if (payment.type === 'qr') {
    if (!payment.receiptConfirmed) return { ok: false, error: invalidPaymentError() }
    return { ok: true, value: { type: 'qr', receiptConfirmed: true } }
  }

  if (payment.receivedCents < totalCents) {
    return { ok: false, error: insufficientCashError(totalCents - payment.receivedCents) }
  }

  return {
    ok: true,
    value: {
      type: 'cash',
      receivedCents: payment.receivedCents,
      changeCents: payment.receivedCents - totalCents,
    },
  }
}

function addDays(today: IsoDate, days: number): IsoDate {
  const date = new Date(`${today}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function customerNotFoundError(customerId: Id): AppError {
  return {
    code: 'CUSTOMER_NOT_FOUND',
    what: 'No se pudo registrar la venta a crédito.',
    why: `El cliente ${customerId} no existe en este dispositivo.`,
    how: 'Actualiza la lista de clientes o elige un cliente registrado.',
  }
}

function customerInactiveError(customerName: string): AppError {
  return {
    code: 'CUSTOMER_INACTIVE',
    what: 'No se pudo registrar la venta a crédito.',
    why: `El cliente ${customerName} está inactivo.`,
    how: 'Elige un cliente activo o pide al Dueño que lo active.',
  }
}

function creditLimitExceededError(availableCents: Cents, totalCents: Cents): AppError {
  return {
    code: 'CREDIT_LIMIT_EXCEEDED',
    what: 'No se pudo registrar la venta a crédito.',
    why: `El cliente dispone de ${formatCents(availableCents)} y la venta cuesta ${formatCents(totalCents)}.`,
    how: 'Reduce el total, registra un abono o elige otro método de pago.',
  }
}

function invalidSaleError(detail: string | undefined): AppError {
  return {
    code: 'INVALID_SALE',
    what: 'No se pudo registrar la venta.',
    why: detail ?? 'Los datos de la venta no son válidos.',
    how: 'Revisa los productos, las cantidades y el método de pago.',
  }
}

function notAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo registrar la venta.',
    why: 'La sesión actual no tiene permiso para vender.',
    how: 'Inicia sesión con una cuenta autorizada y vuelve a intentarlo.',
  }
}

function saleIdentityError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se pudo registrar la venta.',
    why: 'La venta debe registrarse a nombre del usuario que inició sesión.',
    how: 'Usa el vendedor de la sesión actual y vuelve a intentarlo.',
  }
}

function invalidPaymentError(): AppError {
  return {
    code: 'INVALID_PAYMENT',
    what: 'No se pudo cobrar la venta.',
    why: 'Falta confirmar el comprobante del QR.',
    how: 'Confirma el comprobante recibido o elige el cobro en efectivo.',
  }
}

function noOpenCashSessionError(): AppError {
  return {
    code: 'NO_OPEN_CASH_SESSION',
    what: 'No se pudo registrar la venta.',
    why: 'No tienes una caja abierta para este turno.',
    how: 'Abre tu caja y vuelve a intentar la venta.',
  }
}

function insufficientCashError(missingCents: Cents): AppError {
  return {
    code: 'INSUFFICIENT_PAYMENT',
    what: 'No se pudo cobrar la venta.',
    why: `Falta ${formatCents(missingCents)} para completar el cobro.`,
    how: 'Pide el monto completo o elige otro método de pago.',
  }
}

function productNotFoundError(productId: Id): AppError {
  return {
    code: 'PRODUCT_NOT_FOUND',
    what: 'No se pudo registrar la venta.',
    why: `El producto ${productId} no existe en este dispositivo.`,
    how: 'Actualiza la lista de productos y vuelve a intentarlo.',
  }
}

function productInactiveError(productId: Id): AppError {
  return {
    code: 'PRODUCT_INACTIVE',
    what: 'No se pudo registrar la venta.',
    why: `El producto ${productId} está inactivo y no se puede vender.`,
    how: 'Activa el producto desde Inventario o elige otro producto.',
  }
}

function storageError(): AppError {
  return {
    code: 'STORAGE_ERROR',
    what: 'No se pudo guardar la venta.',
    why: 'La venta no se guardó porque falló el almacenamiento del dispositivo.',
    how: 'Vuelve a intentarlo. Si el problema continúa, reinicia la aplicación.',
  }
}
