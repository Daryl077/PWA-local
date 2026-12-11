import type { Cents } from '../../../contracts/common'

export type PackagePricingError =
  | 'INVALID_PACKAGE_QUANTITY'
  | 'INVALID_PACKAGE_PRICE'
  | 'INVALID_UNITS_PER_PRESENTATION'
  | 'PACKAGE_AMOUNT_TOO_LARGE'

export type PackagePricing = {
  /** Unidades que ingresan al stock. */
  quantity: number
  /** Costo unitario redondeado al centavo; es el que se guarda en el lote. */
  unitCostCents: Cents
  /** Total exacto pagado por la línea (paquetes × precio del paquete). */
  lineTotalCents: Cents
}

export type PackagePricingResult =
  | { ok: true; value: PackagePricing }
  | { ok: false; error: PackagePricingError }

/**
 * Divide centavos entre unidades y redondea al centavo más cercano,
 * con el medio centavo hacia arriba. Todo se calcula con enteros.
 */
export function divideCentsHalfUp(totalCents: Cents, units: number): Cents {
  return Math.floor((totalCents * 2 + units) / (units * 2))
}

function invalidPackageQuantity(): PackagePricingResult {
  return { ok: false, error: 'INVALID_PACKAGE_QUANTITY' }
}

/** Convierte paquetes a unidades manteniendo el total exacto del paquete (RF-COM-08, R-16). */
export function calculatePackagePricing(input: {
  packageQuantity: number
  packagePriceCents: Cents
  unitsPerPresentation: number
}): PackagePricingResult {
  const quantityError = validatePackageQuantity(input.packageQuantity)
  if (quantityError) return quantityError
  const priceError = validatePackagePrice(input.packagePriceCents)
  if (priceError) return priceError
  const unitsError = validateUnitsPerPresentation(input.unitsPerPresentation)
  if (unitsError) return unitsError
  const safeError = validateSafeProduct(input)
  if (safeError) return safeError

  const quantity = input.packageQuantity * input.unitsPerPresentation
  const lineTotalCents = input.packageQuantity * input.packagePriceCents

  return {
    ok: true,
    value: {
      quantity,
      unitCostCents: divideCentsHalfUp(lineTotalCents, quantity),
      lineTotalCents,
    },
  }
}

function validatePackageQuantity(packageQuantity: number): PackagePricingResult | null {
  if (!Number.isSafeInteger(packageQuantity) || packageQuantity <= 0) {
    return invalidPackageQuantity()
  }
  return null
}

function validatePackagePrice(packagePriceCents: Cents): PackagePricingResult | null {
  if (!Number.isSafeInteger(packagePriceCents) || packagePriceCents < 0) {
    return { ok: false, error: 'INVALID_PACKAGE_PRICE' }
  }
  return null
}

function validateUnitsPerPresentation(unitsPerPresentation: number): PackagePricingResult | null {
  if (!Number.isSafeInteger(unitsPerPresentation) || unitsPerPresentation < 2) {
    return { ok: false, error: 'INVALID_UNITS_PER_PRESENTATION' }
  }
  return null
}

function validateSafeProduct(input: {
  packageQuantity: number
  packagePriceCents: Cents
  unitsPerPresentation: number
}): PackagePricingResult | null {
  const maxSafe = Number.MAX_SAFE_INTEGER
  if (input.packageQuantity > Math.floor(maxSafe / input.unitsPerPresentation)) {
    return { ok: false, error: 'PACKAGE_AMOUNT_TOO_LARGE' }
  }
  if (input.packagePriceCents > 0 && input.packageQuantity > Math.floor(maxSafe / input.packagePriceCents)) {
    return { ok: false, error: 'PACKAGE_AMOUNT_TOO_LARGE' }
  }
  return null
}
