import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useToday } from './use-today'

afterEach(() => {
  vi.useRealTimers()
})

describe('useToday', () => {
  it('cambia de fecha al pasar la medianoche de La Paz (R-02)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-06T03:59:00.000Z')) // 23:59 en La Paz

    const { result } = renderHook(() => useToday())
    expect(result.current).toBe('2026-12-05')

    act(() => {
      vi.setSystemTime(new Date('2026-12-06T04:01:00.000Z')) // 00:01 en La Paz
      vi.advanceTimersByTime(2 * 60 * 1000)
    })

    expect(result.current).toBe('2026-12-06')
  })

  it('se actualiza al volver a la pestaña', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-06T03:59:00.000Z'))

    const { result } = renderHook(() => useToday())

    act(() => {
      vi.setSystemTime(new Date('2026-12-06T04:01:00.000Z'))
      window.dispatchEvent(new Event('focus'))
    })

    expect(result.current).toBe('2026-12-06')
  })
})
