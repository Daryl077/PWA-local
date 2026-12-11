// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { calculatePackagePricing, divideCentsHalfUp } from './package-pricing'

describe('precio de compra por paquete (RF-COM-08)', () => {
  it('5 cajas de 12 a Bs 120 dan 60 unidades a Bs 10 y un total de Bs 600', () => {
    const result = calculatePackagePricing({
      packageQuantity: 5,
      packagePriceCents: 12000,
      unitsPerPresentation: 12,
    })

    expect(result).toEqual({
      ok: true,
      value: { quantity: 60, unitCostCents: 1000, lineTotalCents: 60000 },
    })
  })

  it('redondea el costo unitario al centavo y conserva el total exacto del paquete', () => {
    const result = calculatePackagePricing({
      packageQuantity: 5,
      packagePriceCents: 10000,
      unitsPerPresentation: 12,
    })

    expect(result).toEqual({
      ok: true,
      value: { quantity: 60, unitCostCents: 833, lineTotalCents: 50000 },
    })
  })

  it('redondea medio centavo hacia arriba', () => {
    expect(divideCentsHalfUp(1, 2)).toBe(1)
    expect(divideCentsHalfUp(3, 2)).toBe(2)
    expect(divideCentsHalfUp(1, 3)).toBe(0)
  })

  it('rechaza paquetes que no son enteros positivos', () => {
    expect(
      calculatePackagePricing({ packageQuantity: 0, packagePriceCents: 100, unitsPerPresentation: 12 }),
    ).toEqual({ ok: false, error: 'INVALID_PACKAGE_QUANTITY' })
    expect(
      calculatePackagePricing({ packageQuantity: 1.5, packagePriceCents: 100, unitsPerPresentation: 12 }),
    ).toEqual({ ok: false, error: 'INVALID_PACKAGE_QUANTITY' })
  })

  it('rechaza un precio negativo', () => {
    expect(
      calculatePackagePricing({ packageQuantity: 1, packagePriceCents: -1, unitsPerPresentation: 12 }),
    ).toEqual({ ok: false, error: 'INVALID_PACKAGE_PRICE' })
  })

  it('rechaza presentaciones de menos de 2 unidades', () => {
    expect(
      calculatePackagePricing({ packageQuantity: 1, packagePriceCents: 100, unitsPerPresentation: 1 }),
    ).toEqual({ ok: false, error: 'INVALID_UNITS_PER_PRESENTATION' })
  })

  it('rechaza cantidades que pasan del entero seguro', () => {
    expect(
      calculatePackagePricing({
        packageQuantity: Number.MAX_SAFE_INTEGER,
        packagePriceCents: 2,
        unitsPerPresentation: 12,
      }),
    ).toEqual({ ok: false, error: 'PACKAGE_AMOUNT_TOO_LARGE' })
  })
})
