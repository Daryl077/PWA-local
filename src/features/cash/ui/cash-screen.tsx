import { useState, type FormEvent } from 'react'

import type { Cents } from '../../../contracts/common'
import { calculateCashSummary, type SalesByMethod } from '../domain/cash-summary'

type Phase = 'closed' | 'open' | 'closing'

const SAMPLE_SALES: SalesByMethod = {
  cashCents: 135_000,
  qrCents: 45_000,
  cardCents: 20_000,
}

const moneyFmt = new Intl.NumberFormat('es-BO', {
  style: 'currency',
  currency: 'BOB',
  minimumFractionDigits: 2,
})

const field =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3 text-base focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600'
const btn =
  'min-h-11 w-full rounded-lg px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
const btnPrimary = `${btn} bg-amber-700 text-white hover:bg-amber-800`
const btnSecondary = `${btn} border border-stone-300 text-stone-800 hover:bg-stone-100`

function formatCents(cents: Cents): string {
  return moneyFmt.format(cents / 100)
}

function parseBsToCents(value: string): Cents | null {
  const n = value.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(n)) return null
  const [w, f = ''] = n.split('.')
  return Number(w) * 100 + Number(f.padEnd(2, '0'))
}

function differenceLabel(diff: Cents): string {
  if (diff > 0) return `Sobrante: ${formatCents(diff)}`
  if (diff < 0) return `Faltante: ${formatCents(Math.abs(diff))}`
  return 'Cuadrado: sin diferencia'
}

function differenceTone(diff: Cents): string {
  if (diff > 0) return 'text-green-700'
  if (diff < 0) return 'text-red-700'
  return 'text-stone-700'
}

/** Pantalla prototipo de caja (RF-CAJ-01, RF-CAJ-02). Sin Dexie ni servicios. */
export function CashScreen() {
  const [phase, setPhase] = useState<Phase>('closed')
  const [openingInput, setOpeningInput] = useState('')
  const [openingFloatCents, setOpeningFloatCents] = useState<Cents>(0)
  const [countedInput, setCountedInput] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<string | null>(null)

  const summary = calculateCashSummary(openingFloatCents, SAMPLE_SALES, 0)
  const countedCents = parseBsToCents(countedInput)
  const liveDiff = countedCents === null ? null : countedCents - summary.expectedCashCents

  function handleOpen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setConfirmation(null)
    const cents = parseBsToCents(openingInput)
    if (cents === null) {
      setFormError('El monto inicial no es válido. Usa bolivianos, por ejemplo 200 o 200,50.')
      return
    }
    setFormError(null)
    setOpeningFloatCents(cents)
    setPhase('open')
  }

  function handleConfirmClose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const counted = parseBsToCents(countedInput)
    if (counted === null) {
      setFormError('El efectivo contado no es válido. Usa bolivianos, por ejemplo 1550 o 1550,00.')
      return
    }
    const closing = calculateCashSummary(openingFloatCents, SAMPLE_SALES, counted)
    setFormError(null)
    setOpeningInput('')
    setCountedInput('')
    setOpeningFloatCents(0)
    setPhase('closed')
    setConfirmation(
      `Caja cerrada. Esperado ${formatCents(closing.expectedCashCents)}, contado ${formatCents(counted)}. ${differenceLabel(closing.differenceCents)}.`,
    )
  }

  const openRows = [
    ['Monto inicial', openingFloatCents, false],
    ['Ventas efectivo', SAMPLE_SALES.cashCents, false],
    ['Ventas QR', SAMPLE_SALES.qrCents, false],
    ['Ventas tarjeta', SAMPLE_SALES.cardCents, false],
    ['Total vendido', summary.totalSoldCents, true],
    ['Efectivo esperado', summary.expectedCashCents, true],
  ] as const

  return (
    <main className="mx-auto min-h-dvh max-w-lg bg-stone-100 px-4 py-6">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold tracking-wide text-amber-700 uppercase">Licorería</p>
          <h1 className="mt-1 text-2xl font-semibold text-stone-900">Caja</h1>
        </div>
        <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
          Prototipo
        </span>
      </header>

      {confirmation ? (
        <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {confirmation}
        </p>
      ) : null}
      {formError ? (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {formError}
        </p>
      ) : null}

      {phase === 'closed' ? (
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-stone-900">Caja cerrada</h2>
          <p className="mt-1 text-sm text-stone-600">Ingresa el fondo para abrir el turno.</p>
          <form className="mt-4 space-y-4" onSubmit={handleOpen} noValidate>
            <label htmlFor="opening-float" className="block text-sm font-medium text-stone-800">
              Monto inicial (Bs)
              <input id="opening-float" className={field} inputMode="decimal" value={openingInput} onChange={(e) => setOpeningInput(e.target.value)} />
            </label>
            <button type="submit" className={btnPrimary}>Abrir caja</button>
          </form>
        </section>
      ) : null}

      {phase === 'open' ? (
        <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-stone-900">Caja abierta</h2>
          <dl className="space-y-2 text-sm text-stone-800">
            {openRows.map(([label, cents, strong]) => (
              <div key={label} className={`flex justify-between gap-3${strong ? ' border-t border-stone-200 pt-2 font-semibold' : ''}`}>
                <dt>{label}</dt>
                <dd className={strong ? undefined : 'font-medium'}>{formatCents(cents)}</dd>
              </div>
            ))}
          </dl>
          <button type="button" className={btnSecondary} onClick={() => { setFormError(null); setCountedInput(''); setPhase('closing') }}>
            Cerrar caja
          </button>
        </section>
      ) : null}

      {phase === 'closing' ? (
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-stone-900">Cierre de caja</h2>
          <p className="mt-1 text-sm text-stone-600">Esperado en caja: {formatCents(summary.expectedCashCents)}</p>
          <form className="mt-4 space-y-4" onSubmit={handleConfirmClose} noValidate>
            <label htmlFor="counted-cash" className="block text-sm font-medium text-stone-800">
              Efectivo contado
              <input id="counted-cash" className={field} inputMode="decimal" value={countedInput} onChange={(e) => setCountedInput(e.target.value)} />
            </label>
            <p className={`text-sm ${liveDiff === null ? 'text-stone-500' : `font-semibold ${differenceTone(liveDiff)}`}`} role="status">
              {liveDiff === null ? 'Escribe el efectivo contado para ver la diferencia.' : differenceLabel(liveDiff)}
            </p>
            <button type="submit" className={btnPrimary}>Confirmar cierre</button>
          </form>
        </section>
      ) : null}
    </main>
  )
}
