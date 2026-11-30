/** Formatea enteros en centavos de boliviano según convención es-BO (Bs 1.234,50). */
export function formatBs(cents: number): string {
  const isNegative = cents < 0
  const absCents = Math.abs(cents)
  const integerPart = Math.floor(absCents / 100)
  const decimalPart = String(absCents % 100).padStart(2, '0')
  const formattedInteger = new Intl.NumberFormat('es-BO').format(integerPart)
  return `${isNegative ? '-' : ''}Bs ${formattedInteger},${decimalPart}`
}
