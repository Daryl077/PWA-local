import { z } from 'zod'

import type { AppError, Cents, Id, IsoDate, IsoDateTime, Result } from '../../../contracts/common'
import type {
  CashSession,
  ComboComponent,
  ComboSaleLine,
  Payment,
  Product,
  ProductPresentation,
  Sale,
  SaleLine,
  StockMovement,
} from '../../../contracts/entities'
import type {
  AuthService,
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
export type SalesServiceCash = {
  getOpenSession(
    sellerId: Id,
    repositories?: Pick<Repositories, 'cashSessions'>,
  ): Promise<CashSession | null>
}
const MAX_LINE_QUANTITY = 10_000

class SaleTransactionFailure extends Error {
  constructor(readonly appError: AppError) {
    super(appError.what)
  }
}

const nonEmptyId = z.string().trim().min(1, 'El identificador no puede estar vacío.')

const saleLineSchema = z.object({
  type: z.literal('product').optional(),
  productId: nonEmptyId,
  quantity: z
    .number()
    .int('La cantidad debe ser un entero.')
    .positive('La cantidad debe ser mayor que cero.')
    .max(MAX_LINE_QUANTITY, 'La cantidad por línea no puede superar 10.000 unidades.'),
})

const presentationSaleLineSchema = z.object({
  type: z.literal('presentation'),
  presentationId: nonEmptyId,
  quantity: z.number().int().positive().max(MAX_LINE_QUANTITY),
})

const comboSaleLineSchema = z.object({
  type: z.literal('combo'),
  comboId: nonEmptyId,
  quantity: z.number().int().positive().max(MAX_LINE_QUANTITY),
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
])

const newSaleSchema = z.object({
  id: nonEmptyId,
  sellerId: nonEmptyId,
  lines: z.array(z.union([saleLineSchema, presentationSaleLineSchema, comboSaleLineSchema])).min(1, 'Agrega al menos un producto a la venta.'),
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

        const session = await this.cash.getOpenSession(sale.sellerId, repositories)
        if (!session) throw new SaleTransactionFailure(noOpenCashSessionError())

        const createdAt = this.now()
        const prepared = await this.prepareLines(sale, today, repositories, createdAt)
        if (!prepared.ok) throw new SaleTransactionFailure(prepared.error)

        const payment = resolveNewPayment(sale.payment, prepared.value.totalCents)
        if (!payment.ok) throw new SaleTransactionFailure(payment.error)

        const pendingSale: Sale = {
          id: sale.id,
          cashSessionId: session.id,
          sellerId: sale.sellerId,
          lines: prepared.value.lines,
          totalCents: prepared.value.totalCents,
          payment: payment.value,
          createdAt,
        }

        const savedSale = pendingSale

        for (const movement of prepared.value.movements) {
          await repositories.stockMovements.add(movement)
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
    occurredAt: IsoDateTime,
  ): Promise<Result<{ lines: SaleLine[]; movements: StockMovement[]; totalCents: Cents }>> {
    const lines: SaleLine[] = []
    const movements: StockMovement[] = []
    let totalCents = 0
    const mergedLines = mergeSaleLines(sale.lines)
    if (!mergedLines.ok) return mergedLines

    for (const requested of mergedLines.value) {
      const prepared = await this.prepareSaleLine(sale, requested, today, repositories, occurredAt)
      if (!prepared.ok) return prepared
      lines.push(...prepared.value.lines)
      movements.push(...prepared.value.movements)
      totalCents += prepared.value.totalCents
    }

    return { ok: true, value: { lines, movements, totalCents } }
  }

  private async prepareSaleLine(
    sale: NewSale,
    requested: NewSale['lines'][number],
    today: IsoDate,
    repositories: Repositories,
    occurredAt: IsoDateTime,
  ): Promise<Result<{ lines: SaleLine[]; movements: StockMovement[]; totalCents: Cents }>> {
    if (requested.type === 'combo') {
      return this.prepareComboSaleLine(sale, requested, today, repositories, occurredAt)
    }

    const target = await resolveSaleTarget(requested, repositories)
    if (!target.ok) return target

    const units = requested.type === 'presentation'
      ? requested.quantity * target.value.presentation!.unitsPerPresentation
      : requested.quantity
    if (!Number.isSafeInteger(units)) {
      return { ok: false, error: invalidSaleError('La cantidad de unidades de la presentación supera el límite permitido.') }
    }

    const allocation = await this.inventory.allocateForSaleFromTx(repositories, target.value.product.id, units, today)
    if (!allocation.ok) return { ok: false, error: saleAllocationError(allocation.error, requested, units) }
    return buildPreparedSaleLine(sale, requested, target.value, allocation.value, occurredAt, this.newId)
  }

  private async prepareComboSaleLine(
    sale: NewSale,
    requested: Extract<NewSale['lines'][number], { type: 'combo' }>,
    today: IsoDate,
    repositories: Repositories,
    occurredAt: IsoDateTime,
  ): Promise<Result<{ lines: SaleLine[]; movements: StockMovement[]; totalCents: Cents }>> {
    const combo = await repositories.combos.get(requested.comboId)
    if (!combo || !combo.active) return { ok: false, error: comboUnavailableError() }

    const snapshots: ComboSaleLine['components'] = []
    const movements: StockMovement[] = []
    let normalPriceTotalCents = 0
    for (const component of combo.components) {
      const prepared = await this.prepareComboComponent(component, requested.quantity, today, repositories, sale, occurredAt)
      if (!prepared.ok) return prepared
      snapshots.push(prepared.value.snapshot)
      normalPriceTotalCents += prepared.value.normalPriceCents
      if (!Number.isSafeInteger(normalPriceTotalCents)) {
        return { ok: false, error: invalidSaleError('La suma de precios normales del combo supera el límite permitido.') }
      }
      movements.push(...prepared.value.movements)
    }

    if (combo.priceCents > 0 && normalPriceTotalCents === 0) {
      return { ok: false, error: comboNormalPriceError() }
    }

    const line: ComboSaleLine = {
      type: 'combo',
      comboId: combo.id,
      quantity: requested.quantity,
      unitPriceCents: combo.priceCents,
      components: snapshots,
      stockMovementIds: movements.map((movement) => movement.id),
    }
    return {
      ok: true,
      value: { lines: [line], movements, totalCents: requested.quantity * combo.priceCents },
    }
  }

  private async prepareComboComponent(
    component: ComboComponent,
    comboQuantity: number,
    today: IsoDate,
    repositories: Repositories,
    sale: NewSale,
    occurredAt: IsoDateTime,
  ): Promise<Result<{ snapshot: ComboSaleLine['components'][number]; movements: StockMovement[]; normalPriceCents: Cents }>> {
    const product = await repositories.products.get(component.productId)
    if (!product) return { ok: false, error: comboProductNotFoundError(component.productId) }
    if (!product.active) return { ok: false, error: comboProductInactiveError(product.name) }
    const units = component.quantity * comboQuantity
    if (!Number.isSafeInteger(units)) {
      return { ok: false, error: invalidSaleError('La cantidad de un componente del combo supera el límite permitido.') }
    }
    const allocation = await this.inventory.allocateForSaleFromTx(repositories, product.id, units, today)
    if (!allocation.ok) return { ok: false, error: comboStockError(allocation.error, product.name, units) }
    return { ok: true, value: {
      snapshot: { productId: component.productId, quantity: component.quantity, normalUnitPriceCents: product.priceCents },
      movements: allocation.value.map((assigned) => ({
        id: this.newId(), type: 'sale', productId: product.id, lotId: assigned.lotId,
        quantity: assigned.quantity, saleId: sale.id, occurredAt, userId: sale.sellerId,
      })),
      normalPriceCents: component.quantity * product.priceCents,
    } }
  }
}

type SaleTarget = { product: Product; presentation: ProductPresentation | null }
type StandardSaleInputLine = Exclude<NewSale['lines'][number], { type: 'combo' }>

async function resolveSaleTarget(
  requested: StandardSaleInputLine,
  repositories: Repositories,
): Promise<Result<SaleTarget>> {
  let presentation: ProductPresentation | null = null
  let productId: Id
  if (requested.type === 'presentation') {
    presentation = await repositories.presentations.get(requested.presentationId) ?? null
    if (!presentation || !presentation.active) return { ok: false, error: presentationUnavailableError() }
    productId = presentation.productId
  } else {
    productId = requested.productId
  }

  const product = await repositories.products.get(productId)
  if (!product) return { ok: false, error: productNotFoundError(productId) }
  if (!product.active) return { ok: false, error: productInactiveError(productId) }
  return { ok: true, value: { product, presentation } }
}

function saleAllocationError(
  error: AppError,
  requested: StandardSaleInputLine,
  requestedUnits: number,
): AppError {
  if (requested.type !== 'presentation' || error.code !== 'INSUFFICIENT_STOCK') return error
  const availableMatch = error.why.match(/Quedan (\d+) unidades/)
  const available = Number(availableMatch?.[1] ?? 0)
  return presentationInsufficientStockError(Math.max(0, requestedUnits - available))
}

function comboStockError(error: AppError, productName: string, requestedUnits: number): AppError {
  if (error.code !== 'INSUFFICIENT_STOCK') return error
  const availableMatch = error.why.match(/Quedan (\d+) unidades/)
  const available = Number(availableMatch?.[1] ?? 0)
  const missingUnits = Math.max(0, requestedUnits - available)
  return {
    code: 'INSUFFICIENT_STOCK',
    what: 'No hay stock suficiente para vender el combo.',
    why: `Falta ${missingUnits} ${missingUnits === 1 ? 'unidad' : 'unidades'} del producto ${productName}: necesitas ${requestedUnits} y quedan ${available}.`,
    how: 'Reduce la cantidad del combo o pide al Dueño que ingrese o ajuste ese producto.',
  }
}

function comboUnavailableError(): AppError {
  return {
    code: 'COMBO_UNAVAILABLE',
    what: 'No se pudo vender el combo.',
    why: 'El combo no existe o está desactivado.',
    how: 'Actualiza la lista y elige un combo activo.',
  }
}

function comboProductNotFoundError(productId: Id): AppError {
  return {
    code: 'COMBO_PRODUCT_NOT_FOUND',
    what: 'No se pudo vender el combo.',
    why: `El producto ${productId} de este combo ya no existe.`,
    how: 'Pide al Dueño que revise el combo y actualice sus componentes.',
  }
}

function comboProductInactiveError(productName: string): AppError {
  return {
    code: 'COMBO_COMPONENT_INACTIVE',
    what: 'No se pudo vender el combo.',
    why: `El producto ${productName} está inactivo.`,
    how: 'Pide al Dueño que active el producto o edite el combo.',
  }
}

function comboNormalPriceError(): AppError {
  return {
    code: 'COMBO_INVALID_NORMAL_PRICE',
    what: 'No se pudo vender el combo.',
    why: 'Sus productos no tienen un precio normal mayor que cero para repartir el ingreso.',
    how: 'Pide al Dueño que actualice los precios normales y vuelva a vender el combo.',
  }
}

function buildPreparedSaleLine(
  sale: NewSale,
  requested: StandardSaleInputLine,
  target: SaleTarget,
  allocation: LotAllocation[],
  occurredAt: IsoDateTime,
  newId: () => Id,
): Result<{ lines: SaleLine[]; movements: StockMovement[]; totalCents: Cents }> {
  const movements = allocation.map((assigned): StockMovement => ({
    id: newId(),
    type: 'sale',
    productId: target.product.id,
    lotId: assigned.lotId,
    quantity: assigned.quantity,
    saleId: sale.id,
    occurredAt,
    userId: sale.sellerId,
  }))

  if (requested.type === 'presentation') {
    const presentation = target.presentation!
    return {
      ok: true,
      value: {
        lines: [{
          type: 'presentation',
          presentationId: presentation.id,
          productId: target.product.id,
          quantity: requested.quantity,
          unitsPerPresentation: presentation.unitsPerPresentation,
          unitPriceCents: presentation.priceCents,
          stockMovementIds: movements.map((movement) => movement.id),
        }],
        movements,
        totalCents: requested.quantity * presentation.priceCents,
      },
    }
  }

  const lines: SaleLine[] = allocation.map((assigned, index) => ({
    type: 'product',
    productId: target.product.id,
    lotId: assigned.lotId,
    quantity: assigned.quantity,
    unitPriceCents: target.product.priceCents,
    unitCostCents: assigned.unitCostCents,
    stockMovementIds: [movements[index]!.id],
  }))
  const totalCents = allocation.reduce((total, assigned) => total + assigned.quantity * target.product.priceCents, 0)
  return { ok: true, value: { lines, movements, totalCents } }
}

function mergeSaleLines(lines: NewSale['lines']): Result<NewSale['lines']> {
  const quantities = new Map<string, NewSale['lines'][number]>()
  for (const line of lines) {
    const key = line.type === 'presentation'
      ? `presentation:${line.presentationId}`
      : line.type === 'combo'
        ? `combo:${line.comboId}`
        : `product:${line.productId}`
    const existing = quantities.get(key)
    const quantity = (existing?.quantity ?? 0) + line.quantity
    if (quantity > MAX_LINE_QUANTITY) {
      return {
        ok: false,
        error: invalidSaleError('La cantidad acumulada por producto no puede superar 10.000 unidades.'),
      }
    }
    quantities.set(key, { ...line, quantity })
  }

  return {
    ok: true,
    value: [...quantities.values()],
  }
}

function resolveNewPayment(
  payment: NewSale['payment'],
  totalCents: Cents,
): Result<Payment> {
  return resolvePayment(payment, totalCents)
}

/** Valida el cobro y calcula el vuelto en efectivo (R-05). */
export function resolvePayment(
  payment: NewSale['payment'],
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

function presentationUnavailableError(): AppError {
  return {
    code: 'PRESENTATION_UNAVAILABLE',
    what: 'No se pudo vender la presentación.',
    why: 'La presentación no existe o está desactivada.',
    how: 'Actualiza el catálogo y elige una presentación activa.',
  }
}

function presentationInsufficientStockError(missingUnits: number): AppError {
  return {
    code: 'INSUFFICIENT_STOCK',
    what: 'No hay unidades suficientes para vender la presentación.',
    why: `Faltan ${missingUnits} unidades para completar la venta.`,
    how: 'Revisa el inventario o pide al Dueño que registre un ingreso o ajuste de stock.',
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
