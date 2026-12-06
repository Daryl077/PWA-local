import type { Cents } from '../../../contracts/common'

const moneyFormatter = new Intl.NumberFormat('es-BO', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** Muestra centavos como `Bs 1.234,50` (RNF-PLA-01). */
export function formatCents(cents: Cents): string {
  return `Bs ${moneyFormatter.format(cents / 100)}`
}

/** Convierte un monto escrito en bolivianos a centavos, o null si no es válido. */
export function parseBsToCents(text: string): Cents | null {
  const normalized = text.trim().replaceAll(' ', '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null

  const [whole = '0', fraction = ''] = normalized.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}
