import { describe, expect, it } from 'vitest'
import { formatBs, parseBsToCents } from './format'

describe('parseBsToCents', () => {
  it('convierte bolivianos enteros y con hasta dos decimales sin float', () => {
    expect(parseBsToCents('12')).toBe(1200)
    expect(parseBsToCents('10,50')).toBe(1050)
    expect(parseBsToCents('12.25')).toBe(1225)
    expect(parseBsToCents('0,01')).toBe(1)
    expect(parseBsToCents(' 7,5 ')).toBe(750)
  })

  it('rechaza montos inválidos, negativos o con más de dos decimales', () => {
    expect(parseBsToCents('')).toBeNull()
    expect(parseBsToCents('-5')).toBeNull()
    expect(parseBsToCents('10,555')).toBeNull()
    expect(parseBsToCents('1.234,50')).toBeNull()
    expect(parseBsToCents('abc')).toBeNull()
  })

  it('formatea centavos como bolivianos con dos decimales', () => {
    expect(formatBs(3325)).toBe('Bs 33,25')
  })
})
