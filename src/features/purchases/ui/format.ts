/** Formatea enteros en centavos de boliviano según convención es-BO (Bs 1.234,50). */
export function formatBs(cents: number): string {
  const isNegative = cents < 0
  const absCents = Math.abs(cents)
  const integerPart = Math.floor(absCents / 100)
  const decimalPart = String(absCents % 100).padStart(2, '0')
  const formattedInteger = new Intl.NumberFormat('es-BO').format(integerPart)
  return `${isNegative ? '-' : ''}Bs ${formattedInteger},${decimalPart}`
}

const BS_AMOUNT_PATTERN = /^\d+(?:[.,]\d{1,2})?$/

/**
 * Convierte un monto escrito en bolivianos a centavos enteros, sin usar float.
 * Acepta coma o punto como separador decimal y hasta dos decimales ("12", "10,50", "12.25").
 * Devuelve `null` si el texto no es un monto válido (vacío, negativo o con más de dos decimales).
 */
export function parseBsToCents(value: string): number | null {
  const trimmed = value.trim()
  if (!BS_AMOUNT_PATTERN.test(trimmed)) return null

  const separatorIndex = trimmed.search(/[.,]/)
  const wholeBs = Number.parseInt(
    separatorIndex === -1 ? trimmed : trimmed.slice(0, separatorIndex),
    10,
  )
  if (!Number.isSafeInteger(wholeBs)) return null

  const decimals =
    separatorIndex === -1 ? '00' : trimmed.slice(separatorIndex + 1).padEnd(2, '0')
  const cents = wholeBs * 100 + Number.parseInt(decimals, 10)

  return Number.isSafeInteger(cents) ? cents : null
}
