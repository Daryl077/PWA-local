import type { Cents, Id, IsoDateTime, Result } from '../../contracts/common'
import type { Sale, SaleLine } from '../../contracts/entities'
import type { NewSale, SalesService } from '../../contracts/services'
import { resolvePayment } from './domain/sales-service'

/** Opciones para precargar ventas y precios en el fake de otros módulos. */
export type SalesFakeOptions = {
  initialSales?: Sale[]
  pricesByProductId?: Record<Id, Cents>
  cashSessionId?: Id
  hasOpenCashSession?: boolean
  now?: () => IsoDateTime
}

/**
 * Versión en memoria de SalesService para las pruebas de otros módulos.
 * Repite el mismo contrato: idempotencia por `id`, cobro cash/qr y filtros de
 * `listSales`, sin depender de Dexie ni del inventario real.
 */
export function createSalesFake(options: SalesFakeOptions = {}): SalesService {
  const sales: Sale[] = [...(options.initialSales ?? [])]
  const prices = options.pricesByProductId ?? {}
  const cashSessionId = options.cashSessionId ?? 'fake-cash-session'
  const hasOpenCashSession = options.hasOpenCashSession ?? true
  const now = options.now ?? (() => new Date().toISOString())

  function findSale(id: Id): Sale | undefined {
    return sales.find((sale) => sale.id === id)
  }

  return {
    async registerSale(input: NewSale): Promise<Result<Sale>> {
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
