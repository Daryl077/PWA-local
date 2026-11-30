import { useEffect, useState } from 'react'

import type { AppError, IsoDate } from '../../../contracts/common'
import type { AuthService, ExpiringLot, InventoryService } from '../../../contracts/services'

type Props = {
  inventoryService: Pick<InventoryService, 'listExpiringLots'>
  auth: Pick<AuthService, 'can'>
  today: IsoDate
}

const numberFormatter = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 })
const dateFormatter = new Intl.DateTimeFormat('es-BO', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/La_Paz',
})

function formatCents(cents: number): string {
  return `Bs ${numberFormatter.format(Math.trunc(cents / 100))},${String(cents % 100).padStart(2, '0')}`
}

function formatDate(date: IsoDate): string {
  return dateFormatter.format(new Date(`${date}T12:00:00.000Z`))
}

export function ExpirationAlerts({ inventoryService, auth, today }: Props) {
  const [lots, setLots] = useState<ExpiringLot[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<AppError | null>(null)
  const canViewCosts = auth.can('view_costs')

  useEffect(() => {
    let active = true
    async function loadAlerts() {
      if (!canViewCosts) return
      try {
        const result = await inventoryService.listExpiringLots(today, 'owner')
        if (active) setLots(result)
      } catch {
        if (active) setError({
          code: 'EXPIRATION_ALERTS_LOAD_FAILED',
          what: 'No se pudieron cargar las alertas de vencimiento.',
          why: 'El dispositivo no respondió al consultar los lotes.',
          how: 'Vuelve a intentarlo cuando el inventario esté disponible.',
        })
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void loadAlerts()
    return () => { active = false }
  }, [canViewCosts, inventoryService, today])

  if (!canViewCosts) return null

  return (
    <section aria-labelledby="expiration-alerts-title" className="mx-auto w-full max-w-3xl">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-700">Inventario</p>
        <h1 id="expiration-alerts-title" className="mt-1 text-2xl font-semibold text-stone-900">Próximos vencimientos</h1>
      </header>
      {error ? <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error.what} {error.why} {error.how}</p> : null}
      {isLoading ? <p role="status" className="mt-4 text-stone-600">Cargando alertas…</p> : null}
      {!isLoading && !error && lots.length === 0 ? <p className="mt-4 text-stone-600">No hay lotes próximos a vencer.</p> : null}
      {!isLoading && lots.length > 0 ? <ul className="mt-4 space-y-3">
        {lots.map((lot) => <li key={lot.lotId} className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="font-semibold text-stone-900">{lot.productName}</h2>
          <p className="mt-1 text-sm text-stone-700">Vence el {formatDate(lot.expiryDate)} · {lot.daysLeft} días</p>
          {lot.unitCostCents !== null ? <p className="text-sm text-stone-700">Costo unitario: {formatCents(lot.unitCostCents)}</p> : null}
        </li>)}
      </ul> : null}
    </section>
  )
}
