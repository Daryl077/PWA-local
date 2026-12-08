import { useState } from 'react'

import type { AppError, Cents, IsoDate } from '../../../contracts/common'
import type { WasteReason } from '../../../contracts/entities'
import type {
  AuthService,
  CustomerReceivable,
  DailyShiftReport,
  ProductProfitReport,
  ReportsService,
  WasteAndExpiryReport,
} from '../../../contracts/services'
import { todayInLaPaz } from '../../../shared/dates'
import { formatCents } from '../../../shared/money'

type View = 'daily' | 'profits' | 'waste' | 'receivables'

type ListViewState<T> = {
  data: T[] | null
  error: AppError | null
}

type DailyState = ListViewState<DailyShiftReport> & { date: IsoDate }

type ProfitsState = ListViewState<ProductProfitReport> & {
  from: IsoDate
  to: IsoDate
}

type WasteState = {
  data: WasteAndExpiryReport | null
  error: AppError | null
  from: IsoDate
  to: IsoDate
  today: IsoDate
}

type ReceivablesState = ListViewState<CustomerReceivable>

export type ReportsScreenProps = {
  auth: Pick<AuthService, 'can' | 'currentUser'>
  reports: Pick<
    ReportsService,
    'getDailyShiftSummary' | 'getProductProfits' | 'getWasteAndExpiryReport' | 'getReceivables'
  >
  today?: IsoDate
}

const button =
  'min-h-11 w-full rounded-lg border border-stone-300 px-4 text-base font-semibold ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
const buttonPrimary = `${button} bg-amber-700 text-white hover:bg-amber-800`
const field =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base ' +
  'focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600'

function localToday(): IsoDate {
  return todayInLaPaz()
}

function formatOptionalCents(cents: Cents | null): string {
  return cents === null ? 'No disponible' : formatCents(cents)
}

type ViewStatus = 'loading' | 'error' | 'empty' | 'ready'

function viewStatus(itemCount: number | null, hasError: boolean): ViewStatus {
  if (hasError) return 'error'
  if (itemCount === null) return 'loading'
  if (itemCount === 0) return 'empty'
  return 'ready'
}

function ErrorNotice(props: { error: AppError | null }) {
  if (!props.error) return null
  return (
    <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
      {props.error.what} {props.error.why} {props.error.how}
    </p>
  )
}

function differenceLabel(differenceCents: Cents): string {
  if (differenceCents > 0) return `Sobrante: ${formatCents(differenceCents)}`
  if (differenceCents < 0) return `Faltante: ${formatCents(Math.abs(differenceCents))}`
  return 'Cuadrado: sin diferencia'
}

function differenceTone(differenceCents: Cents): string {
  if (differenceCents > 0) return 'text-green-700'
  if (differenceCents < 0) return 'text-red-700'
  return 'text-stone-700'
}

function formatDay(value: string): string {
  const isoDate = value.includes('T') ? todayInLaPaz(new Date(value)) : value
  return new Intl.DateTimeFormat('es-BO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/La_Paz',
  }).format(new Date(`${isoDate}T12:00:00.000Z`))
}

function wasteReasonLabel(reason: WasteReason): string {
  switch (reason) {
    case 'expired':
      return 'Vencido'
    case 'broken':
      return 'Roto'
    case 'other':
      return 'Otro'
  }
}

function loadReportsError(): AppError {
  return {
    code: 'REPORTS_LOAD_FAILED',
    what: 'No se pudo cargar el reporte.',
    why: 'El dispositivo no respondió al consultar los datos.',
    how: 'Revisa el espacio libre del teléfono o la tablet y vuelve a intentarlo.',
  }
}

function permissionDeniedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se puede ver el reporte.',
    why: 'Solo el Dueño con la sesión activa puede consultar los reportes.',
    how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
  }
}

export function ReportsScreen({ auth, reports, today: todayProp }: ReportsScreenProps) {
  const today = todayProp ?? localToday()

  const [view, setView] = useState<View>('daily')
  const [daily, setDaily] = useState<DailyState>({ date: today, data: null, error: null })
  const [profits, setProfits] = useState<ProfitsState>({
    from: today,
    to: today,
    data: null,
    error: null,
  })
  const [waste, setWaste] = useState<WasteState>({
    from: today,
    to: today,
    today,
    data: null,
    error: null,
  })
  const [receivables, setReceivables] = useState<ReceivablesState>({ data: null, error: null })

  const user = auth.currentUser()
  const canViewReports = Boolean(user && auth.can('view_reports'))

  async function consultDaily(): Promise<void> {
    setDaily((current) => ({ ...current, data: null, error: null }))
    try {
      const result = await reports.getDailyShiftSummary(daily.date)
      if (result.ok) setDaily((current) => ({ ...current, data: result.value }))
      else setDaily((current) => ({ ...current, error: result.error }))
    } catch {
      setDaily((current) => ({ ...current, error: loadReportsError() }))
    }
  }

  async function consultProfits(): Promise<void> {
    setProfits((current) => ({ ...current, data: null, error: null }))
    try {
      const result = await reports.getProductProfits(profits.from, profits.to)
      if (result.ok) setProfits((current) => ({ ...current, data: result.value }))
      else setProfits((current) => ({ ...current, error: result.error }))
    } catch {
      setProfits((current) => ({ ...current, error: loadReportsError() }))
    }
  }

  async function consultWaste(): Promise<void> {
    setWaste((current) => ({ ...current, data: null, error: null }))
    try {
      const result = await reports.getWasteAndExpiryReport(waste.from, waste.to, waste.today)
      if (result.ok) setWaste((current) => ({ ...current, data: result.value }))
      else setWaste((current) => ({ ...current, error: result.error }))
    } catch {
      setWaste((current) => ({ ...current, error: loadReportsError() }))
    }
  }

  async function consultReceivables(): Promise<void> {
    setReceivables({ data: null, error: null })
    try {
      const result = await reports.getReceivables(today)
      if (result.ok) setReceivables({ data: result.value, error: null })
      else setReceivables({ data: null, error: result.error })
    } catch {
      setReceivables({ data: null, error: loadReportsError() })
    }
  }

  if (!canViewReports) {
    return (
      <section className="mx-auto max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-sm">
        <p className="text-sm font-semibold tracking-wide text-amber-700 uppercase">Licorería</p>
        <h1 className="mt-1 text-2xl font-semibold text-stone-900">Reportes del Dueño</h1>
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">
          {permissionDeniedError().what} {permissionDeniedError().why} {permissionDeniedError().how}
        </p>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-lg space-y-6">
      <header>
        <p className="text-sm font-semibold tracking-wide text-amber-700 uppercase">Licorería</p>
        <h1 className="mt-1 text-2xl font-semibold text-stone-900">Reportes del Dueño</h1>
        <p className="mt-2 text-sm text-stone-600">
          Solo el Dueño consulta costos, ganancias, márgenes y mermas.
        </p>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        <TabButton
          active={view === 'daily'}
          label="Turnos del día"
          onClick={() => setView('daily')}
        />
        <TabButton
          active={view === 'profits'}
          label="Ganancias por producto"
          onClick={() => setView('profits')}
        />
        <TabButton
          active={view === 'waste'}
          label="Mermas y vencimientos"
          onClick={() => setView('waste')}
        />
        <TabButton
          active={view === 'receivables'}
          label="Cuentas por cobrar"
          onClick={() => {
            setView('receivables')
            void consultReceivables()
          }}
        />
      </div>

      {view === 'daily' && (
        <DailyView
          date={daily.date}
          onChangeDate={(value) => setDaily((current) => ({ ...current, date: value }))}
          data={daily.data}
          error={daily.error}
          onConsult={consultDaily}
        />
      )}
      {view === 'profits' && (
        <ProfitsView
          from={profits.from}
          to={profits.to}
          onChangeFrom={(value) => setProfits((current) => ({ ...current, from: value }))}
          onChangeTo={(value) => setProfits((current) => ({ ...current, to: value }))}
          data={profits.data}
          error={profits.error}
          onConsult={consultProfits}
        />
      )}
      {view === 'waste' && (
        <WasteView
          from={waste.from}
          to={waste.to}
          today={waste.today}
          onChangeFrom={(value) => setWaste((current) => ({ ...current, from: value }))}
          onChangeTo={(value) => setWaste((current) => ({ ...current, to: value }))}
          onChangeToday={(value) => setWaste((current) => ({ ...current, today: value }))}
          data={waste.data}
          error={waste.error}
          onConsult={consultWaste}
        />
      )}
      {view === 'receivables' && <ReceivablesView data={receivables.data} error={receivables.error} />}
    </section>
  )
}

function ReceivablesView(props: { data: CustomerReceivable[] | null; error: AppError | null }) {
  const status = viewStatus(props.data?.length ?? null, props.error !== null)
  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-stone-900">Cuentas por cobrar</h2>
      <ErrorNotice error={props.error} />
      {status === 'loading' && <p role="status" className="text-stone-700">Cargando cuentas por cobrar…</p>}
      {status === 'empty' && <p role="status" className="text-stone-700">No hay cuentas por cobrar pendientes.</p>}
      {status === 'ready' && props.data?.map((receivable) => (
        <article key={receivable.customerId} className="space-y-2 rounded-xl border border-stone-200 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold text-stone-900">{receivable.customerName}</h3>
            <p className="font-semibold text-stone-900">Saldo pendiente: {formatCents(receivable.outstandingCents)}</p>
          </div>
          <ul className="grid gap-1 text-sm text-stone-700 sm:grid-cols-2">
            <li>0–30 días: {formatCents(receivable.aging.days0To30Cents)}</li>
            <li>31–60 días: {formatCents(receivable.aging.days31To60Cents)}</li>
            <li>61–90 días: {formatCents(receivable.aging.days61To90Cents)}</li>
            <li>Más de 90 días: {formatCents(receivable.aging.over90DaysCents)}</li>
          </ul>
        </article>
      ))}
    </section>
  )
}

function TabButton(props: {
  active: boolean
  label: string
  onClick: () => void
}) {
  const base =
    'min-h-11 rounded-lg px-4 text-base font-semibold whitespace-nowrap ' +
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600'
  return (
    <button
      className={
        props.active
          ? `${base} bg-amber-700 text-white`
          : `${base} border border-stone-300 text-stone-800 hover:bg-stone-100`
      }
      onClick={props.onClick}
    >
      {props.label}
    </button>
  )
}

function DailyView(props: {
  date: IsoDate
  onChangeDate: (value: string) => void
  data: DailyShiftReport[] | null
  error: AppError | null
  onConsult: () => Promise<void>
}) {
  const status = viewStatus(props.data?.length ?? null, props.error !== null)

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm space-y-5">
      <h2 className="text-lg font-semibold text-stone-900">Resumen diario por turno</h2>
      <div className="space-y-3">
        <label className="block text-sm font-medium text-stone-800">Fecha</label>
        <input
          className={field}
          type="date"
          value={props.date}
          onChange={(event) => props.onChangeDate(event.target.value)}
        />
        <button className={buttonPrimary} onClick={props.onConsult}>
          Consultar
        </button>
      </div>

      {status === 'error' ? <ErrorNotice error={props.error} /> : null}

      {status === 'loading' ? (
        <p role="status" className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
          Cargando turnos…
        </p>
      ) : null}

      {status === 'empty' ? (
        <p className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
          No hay turnos en esta fecha.
        </p>
      ) : null}

      {status === 'ready' && props.data
        ? props.data.map((report) => <SessionRow key={report.sessionId} report={report} />)
        : null}
    </section>
  )
}

function SessionRow(props: { report: DailyShiftReport }) {
  const { report } = props
  const counted = report.countedCents ?? null
  const difference = report.differenceCents ?? null

  return (
    <div className="rounded-lg border border-stone-200 p-4 space-y-3">
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span className="font-semibold text-stone-900">{report.sellerName}</span>
        <span className="text-stone-500">{formatDay(report.openedAt)}</span>
        {report.closedAt ? (
          <span className="text-stone-500">cerrado {formatDay(report.closedAt)}</span>
        ) : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-stone-500">Fondo inicial</dt>
        <dd className="text-stone-800">{formatCents(report.openingFloatCents)}</dd>
        <dt className="text-stone-500">Ventas efectivo</dt>
        <dd className="text-stone-800">{formatCents(report.cashSalesCents)}</dd>
        <dt className="text-stone-500">Ventas QR</dt>
        <dd className="text-stone-800">{formatCents(report.qrSalesCents)}</dd>
        <dt className="text-stone-500">Total vendido</dt>
        <dd className="font-medium">{formatCents(report.totalSalesCents)}</dd>
        <dt className="text-stone-500">Gastos de caja</dt>
        <dd className="text-stone-800">{formatCents(report.expensesCents)}</dd>
        <dt className="text-stone-500">Efectivo esperado</dt>
        <dd className="text-stone-800">{formatCents(report.expectedCashCents)}</dd>
        {counted !== null ? (
          <>
            <dt className="text-stone-500">Efectivo contado</dt>
            <dd className="text-stone-800">{formatCents(counted)}</dd>
            <dt className="text-stone-500">Diferencia</dt>
            <dd className={`font-medium ${differenceTone(difference ?? 0)}`}>
              {differenceLabel(difference ?? 0)}
            </dd>
          </>
        ) : null}
      </dl>
    </div>
  )
}

function ProfitsView(props: {
  from: IsoDate
  to: IsoDate
  onChangeFrom: (value: string) => void
  onChangeTo: (value: string) => void
  data: ProductProfitReport[] | null
  error: AppError | null
  onConsult: () => Promise<void>
}) {
  const status = viewStatus(props.data?.length ?? null, props.error !== null)

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm space-y-5">
      <h2 className="text-lg font-semibold text-stone-900">Ganancias y márgenes por producto</h2>
      <p className="mt-1 text-sm text-stone-600">
        El costo es el del lote del que salió cada unidad (costo real).
      </p>
      <div className="space-y-3">
        <div className="space-y-1">
          <label className="block text-sm font-medium text-stone-800">Desde</label>
          <input
            className={field}
            type="date"
            value={props.from}
            onChange={(event) => props.onChangeFrom(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-sm font-medium text-stone-800">Hasta</label>
          <input
            className={field}
            type="date"
            value={props.to}
            onChange={(event) => props.onChangeTo(event.target.value)}
          />
        </div>
        <button className={buttonPrimary} onClick={props.onConsult}>
          Consultar
        </button>
      </div>

      {status === 'error' ? <ErrorNotice error={props.error} /> : null}

      {status === 'loading' ? (
        <p role="status" className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
          Cargando ganancias…
        </p>
      ) : null}

      {status === 'empty' ? (
        <p className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
          No hay ventas en el período.
        </p>
      ) : null}

      {status === 'ready' && props.data ? (
        <div className="space-y-2">
          {props.data.map((report) => (
            <div key={report.productId} className="rounded-lg border border-stone-200 p-4">
              <div className="flex justify-between text-sm">
                <span className="font-semibold text-stone-900">{report.productName}</span>
                <span className="text-stone-500">{report.unitsSold} unidades</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm mt-2">
                <dt className="text-stone-500">Ingresos</dt>
                <dd className="text-stone-800">{formatCents(report.revenueCents)}</dd>
                <dt className="text-stone-500">Costo real</dt>
                <dd className="text-stone-800">{formatCents(report.costCents)}</dd>
                <dt className="text-stone-500">Ganancia</dt>
                <dd className="font-medium">{formatCents(report.profitCents)}</dd>
                <dt className="text-stone-500">Margen</dt>
                <dd className="font-medium">{report.marginPercent}%</dd>
              </dl>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  )
}

function WasteView(props: {
  from: IsoDate
  to: IsoDate
  today: IsoDate
  onChangeFrom: (value: string) => void
  onChangeTo: (value: string) => void
  onChangeToday: (value: string) => void
  data: WasteAndExpiryReport | null
  error: AppError | null
  onConsult: () => Promise<void>
}) {
  const loading = props.data === null && props.error === null
  const data = props.data

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm space-y-5">
      <h2 className="text-lg font-semibold text-stone-900">Mermas y lotes por vencer</h2>
      <div className="space-y-3">
        <div className="space-y-1">
          <label className="block text-sm font-medium text-stone-800">Desde</label>
          <input
            className={field}
            type="date"
            value={props.from}
            onChange={(event) => props.onChangeFrom(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-sm font-medium text-stone-800">Hasta</label>
          <input
            className={field}
            type="date"
            value={props.to}
            onChange={(event) => props.onChangeTo(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-sm font-medium text-stone-800">Hoy</label>
          <input
            className={field}
            type="date"
            value={props.today}
            onChange={(event) => props.onChangeToday(event.target.value)}
          />
        </div>
        <button className={buttonPrimary} onClick={props.onConsult}>
          Consultar
        </button>
      </div>

      {props.error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {props.error.what} {props.error.why} {props.error.how}
        </p>
      ) : null}

      {loading ? (
        <p role="status" className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
          Cargando mermas y vencimientos…
        </p>
      ) : null}

      {!loading && !props.error && data ? (
        <>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-stone-800">Mermas del período</h3>
            {data.wastes.length === 0 ? (
              <p className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
                Sin mermas registradas en el período.
              </p>
            ) : null}
            {data.wastes.map((waste) => (
              <div key={waste.movementId} className="rounded-lg border border-stone-200 p-4">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="font-semibold text-stone-900">{waste.productName}</span>
                  <span className="text-stone-500">
                    {formatDay(waste.occurredAt)}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm mt-2">
                  <dt className="text-stone-500">Lote</dt>
                  <dd className="text-stone-800">{waste.lotId}</dd>
                  <dt className="text-stone-500">Cantidad</dt>
                  <dd className="text-stone-800">{waste.quantity}</dd>
                  <dt className="text-stone-500">Motivo</dt>
                  <dd className="text-stone-800">{wasteReasonLabel(waste.reason)}</dd>
                  <dt className="text-stone-500">Pérdida</dt>
                  <dd className="font-medium text-red-700">{formatCents(waste.lossCents)}</dd>
                </dl>
              </div>
            ))}
            <div className="border-t border-stone-200 pt-3 mt-3">
              <dl className="flex justify-between text-sm">
                <dt className="text-stone-500">Pérdida total</dt>
                <dd className="font-medium text-red-700">{formatCents(data.totalWasteLossCents)}</dd>
              </dl>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <h3 className="text-sm font-semibold text-stone-800">
              Lotes que vencen en el período
            </h3>
            {data.expiringLots.length === 0 ? (
              <p className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
                Sin lotes con stock que venzan en el período.
              </p>
            ) : null}
            {data.expiringLots.map((lot) => (
              <div key={lot.lotId} className="rounded-lg border border-stone-200 p-4">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span className="font-semibold text-stone-900">{lot.productName}</span>
                  <span className="text-stone-500">vence {formatDay(lot.expiryDate)}</span>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm mt-2">
                  <dt className="text-stone-500">Lote</dt>
                  <dd className="text-stone-800">{lot.lotId}</dd>
                  <dt className="text-stone-500">Días restantes</dt>
                  <dd className="text-stone-800">{lot.daysLeft}</dd>
                  <dt className="text-stone-500">Costo unitario</dt>
                  <dd className="text-stone-800">{formatOptionalCents(lot.unitCostCents)}</dd>
                </dl>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </section>
  )
}

