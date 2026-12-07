import { useEffect, useState } from 'react'

import type { IsoDate } from '../contracts/common'
import { todayInLaPaz } from './dates'

const DAY_MS = 24 * 60 * 60 * 1000
const LA_PAZ_UTC_OFFSET_MS = -4 * 60 * 60 * 1000

/**
 * Fecha de hoy en La Paz, viva durante toda la sesión. Se refresca al pasar la
 * medianoche local y cuando la pestaña vuelve a primer plano (R-02).
 */
export function useToday(): IsoDate {
  const [today, setToday] = useState<IsoDate>(() => todayInLaPaz())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>

    function refresh() {
      const next = todayInLaPaz()
      setToday((current) => (current === next ? current : next))
    }

    function scheduleNextMidnight() {
      timer = setTimeout(() => {
        refresh()
        scheduleNextMidnight()
      }, millisecondsUntilNextLaPazMidnight())
    }

    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') refresh()
    }

    refresh()
    scheduleNextMidnight()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refreshWhenVisible)

    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [])

  return today
}

/** Milisegundos que faltan para la próxima medianoche en La Paz (UTC−4). */
function millisecondsUntilNextLaPazMidnight(now: Date = new Date()): number {
  const laPazNowMs = now.getTime() + LA_PAZ_UTC_OFFSET_MS
  return DAY_MS - (laPazNowMs % DAY_MS)
}
