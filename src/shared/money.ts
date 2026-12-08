import type { Cents } from '../contracts/common'

const MAX_AMOUNT_CENTS = 100_000_000_000
const wholeNumberFormatter = new Intl.NumberFormat('es-BO', {
  maximumFractionDigits: 0,
})

/** Muestra centavos como `Bs 1.234,50`; los negativos usan `-Bs 50,00`. */
export function formatCents(cents: Cents): string {
  const absoluteCents = Math.abs(cents)
  const wholeBolivianos = Math.trunc(absoluteCents / 100)
  const fractionCents = String(absoluteCents % 100).padStart(2, '0')
  const sign = cents < 0 ? '-' : ''

  return `${sign}Bs ${wholeNumberFormatter.format(wholeBolivianos)},${fractionCents}`
}

/** Convierte bolivianos escritos con coma o punto decimal en centavos seguros. */
export function parseBsToCents(value: string): Cents | null {
  const normalized = value.replace(/\s+/g, '')
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(normalized)
  if (!match) return null

  const wholeBolivianos = Number(match[1])
  if (!Number.isSafeInteger(wholeBolivianos)) return null

  const fractionText = match[2] ?? ''
  const fractionCents = Number(fractionText.padEnd(2, '0'))
  const amountCents = wholeBolivianos * 100 + fractionCents
  if (!Number.isSafeInteger(amountCents) || amountCents > MAX_AMOUNT_CENTS) return null

  return amountCents
}
