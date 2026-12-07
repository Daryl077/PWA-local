/** Fecha real del calendario en formato YYYY-MM-DD. Rechaza días inexistentes (ej. 2026-02-30). */
export function isRealIsoDate(text: string): boolean {
  if (!hasValidIsoFormat(text)) return false
  const [yearText, monthText, dayText] = text.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false
  }
  if (month < 1 || month > 12 || day < 1) return false
  return day <= daysInMonth(year, month)
}

function hasValidIsoFormat(text: string): boolean {
  if (!text) return false
  return text.length === 10 && text.charAt(4) === '-' && text.charAt(7) === '-'
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

/** Fecha del día en la zona horaria de La Paz, formato YYYY-MM-DD. */
export function todayInLaPaz(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })

  const parts = formatter.formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value ?? ''
  const month = parts.find((part) => part.type === 'month')?.value ?? ''
  const day = parts.find((part) => part.type === 'day')?.value ?? ''

  return `${year}-${month}-${day}`
}
