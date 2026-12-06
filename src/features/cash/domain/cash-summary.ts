import type { Cents } from '../../../contracts/common'

/** Ventas del turno por método de pago (centavos). */
export type SalesByMethod = {
  cashCents: Cents
  qrCents: Cents
  cardCents: Cents
}

export type CashSummary = {
  totalSoldCents: Cents
  expectedCashCents: Cents
  differenceCents: Cents
}

/**
 * Total vendido, efectivo esperado y diferencia del arqueo (R-08, RF-CAJ-01).
 * Esperado = inicial + ventas efectivo. Diferencia = contado − esperado.
 */
export function calculateCashSummary(
  openingFloatCents: Cents,
  sales: SalesByMethod,
  countedCents: Cents,
): CashSummary {
  const totalSoldCents = sales.cashCents + sales.qrCents + sales.cardCents
  const expectedCashCents = openingFloatCents + sales.cashCents
  return {
    totalSoldCents,
    expectedCashCents,
    differenceCents: countedCents - expectedCashCents,
  }
}
