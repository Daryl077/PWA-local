import type { Cents, Id, IsoDateTime, Result } from '../../contracts/common'
import type { Combo, Sale, SaleLine } from '../../contracts/entities'
import type { NewSale, SalesService } from '../../contracts/services'
import { resolvePayment } from './domain/sales-service'

export type SalesFakeOptions = {
  initialSales?: Sale[]
  pricesByProductId?: Record<Id, Cents>
  presentationsById?: Record<Id, { productId: Id; unitsPerPresentation: number; priceCents: Cents }>
  combosById?: Record<Id, Combo>
  cashSessionId?: Id
  hasOpenCashSession?: boolean
  now?: () => IsoDateTime
}

/** Versión en memoria de SalesService para pruebas de otros módulos. */
export function createSalesFake(options: SalesFakeOptions = {}): SalesService {
  const sales: Sale[] = [...(options.initialSales ?? [])]
  const prices = options.pricesByProductId ?? {}
  const presentations = options.presentationsById ?? {}
  const combos = options.combosById ?? {}
  const cashSessionId = options.cashSessionId ?? 'fake-cash-session'
  const hasOpenCashSession = options.hasOpenCashSession ?? true
  const now = options.now ?? (() => new Date().toISOString())
  let movementSequence = 0

  return {
    async registerSale(input: NewSale): Promise<Result<Sale>> {
      const existing = sales.find((sale) => sale.id === input.id)
      if (existing) return { ok: true, value: existing }
      if (!hasOpenCashSession) return { ok: false, error: noOpenCashSessionError() }
      if (input.lines.length === 0) return { ok: false, error: emptySaleError() }

      const lines: SaleLine[] = []
      for (const line of input.lines) {
        const result = makeFakeSaleLine(line, prices, presentations, combos, () => `fake-movement-${++movementSequence}`)
        if (!result.ok) return result
        lines.push(result.value)
      }
      const totalCents = lines.reduce((total, line) => total + line.quantity * line.unitPriceCents, 0)
      const payment = resolvePayment(input.payment, totalCents)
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

    async listSales(filter = {}): Promise<Sale[]> {
      const { cashSessionId: sessionId, from, to } = filter
      return sales
        .filter((sale) => sessionId === undefined || sale.cashSessionId === sessionId)
        .filter((sale) => from === undefined || sale.createdAt >= from)
        .filter((sale) => to === undefined || sale.createdAt <= to)
        .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))
    },
  }
}

function makeFakeSaleLine(
  line: NewSale['lines'][number],
  prices: Record<Id, Cents>,
  presentations: NonNullable<SalesFakeOptions['presentationsById']>,
  combos: Record<Id, Combo>,
  nextMovementId: () => Id,
): Result<SaleLine> {
  if (line.type === 'presentation') {
    const presentation = presentations[line.presentationId]
    if (!presentation) return { ok: false, error: presentationUnavailableError() }
    return { ok: true, value: {
      type: 'presentation', presentationId: line.presentationId, productId: presentation.productId,
      quantity: line.quantity, unitsPerPresentation: presentation.unitsPerPresentation,
      unitPriceCents: presentation.priceCents, stockMovementIds: [nextMovementId()],
    } }
  }
  if (line.type === 'combo') {
    const combo = combos[line.comboId]
    if (!combo?.active) return { ok: false, error: comboUnavailableError() }
    return { ok: true, value: {
      type: 'combo', comboId: combo.id, quantity: line.quantity, unitPriceCents: combo.priceCents,
      components: combo.components.map((component) => ({
        ...component, normalUnitPriceCents: prices[component.productId] ?? 0,
      })),
      stockMovementIds: combo.components.map(() => nextMovementId()),
    } }
  }
  return { ok: true, value: {
    type: 'product', productId: line.productId, lotId: `fake-lot-${line.productId}`,
    quantity: line.quantity, unitPriceCents: prices[line.productId] ?? 0,
    unitCostCents: 0, stockMovementIds: [nextMovementId()],
  } }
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

function presentationUnavailableError() {
  return {
    code: 'PRESENTATION_UNAVAILABLE',
    what: 'No se pudo vender la presentación.',
    why: 'La presentación no está configurada en los datos de prueba.',
    how: 'Agrega la presentación a presentationsById y vuelve a intentar.',
  }
}

function comboUnavailableError() {
  return {
    code: 'COMBO_UNAVAILABLE',
    what: 'No se pudo vender el combo.',
    why: 'El combo no está configurado como activo en los datos de prueba.',
    how: 'Agrega un combo activo a combosById y vuelve a intentar.',
  }
}
