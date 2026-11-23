import { describe, expect, it } from 'vitest'

import { calculateCashSummary } from './cash-summary'

describe('calculateCashSummary (R-08, RF-CAJ-01)', () => {
  const sales = { cashCents: 135_000, qrCents: 45_000, cardCents: 20_000 }

  it('esperado = inicial + ventas efectivo; total = suma de métodos', () => {
    const s = calculateCashSummary(20_000, sales, 0)
    expect(s.expectedCashCents).toBe(155_000)
    expect(s.totalSoldCents).toBe(200_000)
  })

  it('sobrante cuando contado > esperado', () => {
    expect(calculateCashSummary(20_000, sales, 160_000).differenceCents).toBe(5_000)
  })

  it('faltante cuando contado < esperado', () => {
    expect(calculateCashSummary(20_000, sales, 149_500).differenceCents).toBe(-5_500)
  })

  it('cuadrado cuando contado = esperado', () => {
    expect(calculateCashSummary(20_000, sales, 155_000).differenceCents).toBe(0)
  })
})
