import { describe, expect, it } from 'vitest'

import { isRealIsoDate, todayInLaPaz } from './dates'

describe('todayInLaPaz', () => {
  it('usa la hora local de La Paz (UTC-4), no la UTC', () => {
    // 2026-11-21 a las 02:00 UTC son 22:00 del 20 de noviembre en La Paz.
    const fecha = todayInLaPaz(new Date('2026-11-21T02:00:00.000Z'))
    expect(fecha).toBe('2026-11-20')
  })

  it('devuelve el mismo día cuando ya es de día en La Paz', () => {
    const fecha = todayInLaPaz(new Date('2026-11-20T12:00:00.000Z'))
    expect(fecha).toBe('2026-11-20')
  })

  it('medianoche en La Paz se cuenta como ese día', () => {
    // 04:00 UTC del 20 son 00:00 del 20 en La Paz.
    const fecha = todayInLaPaz(new Date('2026-11-20T04:00:00.000Z'))
    expect(fecha).toBe('2026-11-20')
  })

  it('justo antes de medianoche en La Paz es el día anterior', () => {
    // 03:59:59 UTC del 20 son 23:59:59 del 19 en La Paz.
    const fecha = todayInLaPaz(new Date('2026-11-20T03:59:59.999Z'))
    expect(fecha).toBe('2026-11-19')
  })

  it('cambio de mes en La Paz', () => {
    // 03:00 UTC del 1 de diciembre son 23:00 del 30 de noviembre en La Paz.
    const fecha = todayInLaPaz(new Date('2026-12-01T03:00:00.000Z'))
    expect(fecha).toBe('2026-11-30')
  })

  it('cambio de año en La Paz', () => {
    // 03:00 UTC del 1 de enero son 23:00 del 31 de diciembre en La Paz.
    const fecha = todayInLaPaz(new Date('2027-01-01T03:00:00.000Z'))
    expect(fecha).toBe('2026-12-31')
  })

  it('formato siempre YYYY-MM-DD con ceros a la izquierda', () => {
    const fecha = todayInLaPaz(new Date('2026-01-05T12:00:00.000Z'))
    expect(fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(fecha).toBe('2026-01-05')
  })
})

describe('isRealIsoDate', () => {
  it('acepta fechas válidas del calendario', () => {
    expect(isRealIsoDate('2026-11-01')).toBe(true)
    expect(isRealIsoDate('2024-02-29')).toBe(true) // bisiesto
    expect(isRealIsoDate('2026-12-31')).toBe(true)
  })

  it('rechaza días inexistentes', () => {
    expect(isRealIsoDate('2026-02-30')).toBe(false)
    expect(isRealIsoDate('2026-04-31')).toBe(false)
    expect(isRealIsoDate('2023-02-29')).toBe(false) // no bisiesto
  })

  it('rechaza formato inválido', () => {
    expect(isRealIsoDate('2026-1-1')).toBe(false)
    expect(isRealIsoDate('2026/11/01')).toBe(false)
    expect(isRealIsoDate('')).toBe(false)
    expect(isRealIsoDate('not-a-date')).toBe(false)
  })

  it('rechaza mes fuera de rango', () => {
    expect(isRealIsoDate('2026-00-10')).toBe(false)
    expect(isRealIsoDate('2026-13-01')).toBe(false)
  })
})
