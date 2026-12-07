import { describe, expect, it } from 'vitest'

import { formatCents, parseBsToCents } from './money'

describe('formatCents', () => {
  it('muestra miles y centavos en formato boliviano', () => {
    expect(formatCents(123_450)).toBe('Bs 1.234,50')
    expect(formatCents(0)).toBe('Bs 0,00')
  })

  it('pone el signo negativo antes de Bs', () => {
    expect(formatCents(-5_000)).toBe('-Bs 50,00')
  })
})

describe('parseBsToCents', () => {
  it('acepta coma o punto como único separador decimal e ignora espacios', () => {
    expect(parseBsToCents('12')).toBe(1_200)
    expect(parseBsToCents('10,50')).toBe(1_050)
    expect(parseBsToCents('12.25')).toBe(1_225)
    expect(parseBsToCents(' 7 , 5 ')).toBe(750)
  })

  it('rechaza separadores de miles y más de dos decimales', () => {
    expect(parseBsToCents('1.234,50')).toBeNull()
    expect(parseBsToCents('1,234')).toBeNull()
    expect(parseBsToCents('1,2.3')).toBeNull()
  })

  it('rechaza negativos, entradas inválidas y montos que superan el tope', () => {
    expect(parseBsToCents('-5')).toBeNull()
    expect(parseBsToCents('abc')).toBeNull()
    expect(parseBsToCents('')).toBeNull()
    expect(parseBsToCents('1.000.000.000')).toBeNull()
    expect(parseBsToCents('1000000000')).toBe(100_000_000_000)
    expect(parseBsToCents('1000000000,01')).toBeNull()
  })
})
