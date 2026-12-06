import { useEffect, useState, type FormEvent, type ReactNode } from 'react'

import type { Cents } from '../../../contracts/common'
import type { CashExpense, CashSession } from '../../../contracts/entities'
import type { AuthService, CashService, CashSessionSummary } from '../../../contracts/services'

const moneyFmt = new Intl.NumberFormat('es-BO', {
  style: 'currency',
  currency: 'BOB',
  minimumFractionDigits: 2,
})

const field =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600'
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

type Phase = 'closed' | 'open' | 'closing'

export type CashScreenProps = {
  cashService?: CashService
  auth?: Pick<AuthService, 'currentUser' | 'can'>
}

function useOpenSessionLoader(
  service: CashService,
  userId: string | undefined,
  canOpen: boolean,
  setPhase: (phase: Phase) => void,
) {
  const [session, setSession] = useState<CashSession | null>(null)
  const [summary, setSummary] = useState<CashSessionSummary | null>(null)
  const [expenses, setExpenses] = useState<CashExpense[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!userId || !canOpen) return
    ;(async () => {
      setLoading(true)
      const openSession = await service.getOpenSession(userId)
      setSession(openSession)
      if (openSession) {
        setPhase('open')
        const sum = await service.getSessionSummary(openSession.id)
        if (sum.ok) {
          setSummary(sum.value)
          const list = await service.listExpenses(openSession.id)
          setExpenses(list)
        }
      }
      setLoading(false)
    })()
  }, [service, userId, canOpen, setPhase])

  return { session, summary, expenses, loading, setSession, setSummary, setExpenses }
}

/** Manejador de apertura de turno. */
function handleOpen(
  event: FormEvent<HTMLFormElement>,
  userId: string | undefined,
  openingInput: string,
  service: CashService,
  setSession: (session: CashSession | null) => void,
  setSummary: (summary: CashSessionSummary | null) => void,
  setExpenses: (expenses: CashExpense[]) => void,
  setOpeningInput: (value: string) => void,
  setPhase: (phase: Phase) => void,
  setFormError: (message: string | null) => void,
  setConfirmation: (message: string | null) => void,
) {
  event.preventDefault()
  setFormError(null)
  setConfirmation(null)
  if (!userId) {
    setFormError('No hay una sesión de usuario activa. Inicia sesión primero.')
    return
  }
  const cents = parseBsToCents(openingInput)
  if (cents === null) {
    setFormError('El monto inicial no es válido. Usa bolivianos, por ejemplo 200 o 200,50.')
    return
  }
  void service.openSession(userId, cents).then((result) => {
    if (!result.ok) {
      setFormError(result.error.what)
      return
    }
    setSession(result.value)
    setSummary({
      session: result.value,
      cashSalesCents: 0,
      qrSalesCents: 0,
      totalSalesCents: 0,
      expensesCents: 0,
      expectedCashCents: cents,
    })
    setExpenses([])
    setOpeningInput('')
    setPhase('open')
    setConfirmation('Turno abierto. Fondo inicial: ' + formatCents(cents) + '.')
  })
}

/** Manejador de registro de gasto de caja. */
function handleAddExpense(
  event: FormEvent<HTMLFormElement>,
  session: CashSession | null,
  expenseDescription: string,
  expenseAmountInput: string,
  expenses: CashExpense[],
  service: CashService,
  setExpenseDescription: (value: string) => void,
  setExpenseAmountInput: (value: string) => void,
  setPhase: (phase: Phase) => void,
  setExpenses: (expenses: CashExpense[]) => void,
  setSummary: (summary: CashSessionSummary | null) => void,
  setFormError: (message: string | null) => void,
  setConfirmation: (message: string | null) => void,
) {
  event.preventDefault()
  setFormError(null)
  setConfirmation(null)
  if (!session) {
    setFormError('No hay un turno abierto.')
    return
  }
  const amount = parseBsToCents(expenseAmountInput)
  if (amount === null || amount <= 0) {
    setFormError('El monto del gasto no es válido.')
    return
  }
  const description = expenseDescription.trim()
  if (!description) {
    setFormError('Escribe una descripción del gasto.')
    return
  }
  void service
    .addExpense({ cashSessionId: session.id, amountCents: amount, description })
    .then((result) => {
      if (!result.ok) {
        setFormError(result.error.what)
        return
      }
      setExpenseDescription('')
      setExpenseAmountInput('')
      setPhase('open')
      const next = [...expenses, result.value]
      setExpenses(next)
      void service.getSessionSummary(session.id).then((updated) => {
        if (updated.ok) {
          setSummary(updated.value)
          void service.listExpenses(session.id).then((list) => setExpenses(list))
        }
      })
      setConfirmation('Gasto registrado: ' + formatCents(amount) + '.')
    })
}

/** Manejador de cierre de caja. */
function handleConfirmClose(
  event: FormEvent<HTMLFormElement>,
  session: CashSession | null,
  countedInput: string,
  explanationInput: string,
  service: CashService,
  setCountedInput: (value: string) => void,
  setExplanationInput: (value: string) => void,
  setOpeningInput: (value: string) => void,
  setSession: (session: CashSession | null) => void,
  setSummary: (summary: CashSessionSummary | null) => void,
  setExpenses: (expenses: CashExpense[]) => void,
  setPhase: (phase: Phase) => void,
  setFormError: (message: string | null) => void,
  setConfirmation: (message: string | null) => void,
) {
  event.preventDefault()
  setFormError(null)
  setConfirmation(null)
  if (!session) {
    setFormError('No hay un turno abierto.')
    return
  }
  const counted = parseBsToCents(countedInput)
  if (counted === null) {
    setFormError('El efectivo contado no es válido. Usa bolivianos, por ejemplo 1550 o 1550,00.')
    return
  }
  void service
    .closeSession({
      cashSessionId: session.id,
      countedCents: counted,
      explanation: explanationInput.trim() || undefined,
    })
    .then((result) => {
      if (!result.ok) {
        setFormError(result.error.what)
        return
      }
      setSession(null)
      setSummary(null)
      setExpenses([])
      setCountedInput('')
      setExplanationInput('')
      setOpeningInput('')
      setPhase('closed')
      const diff = result.value.closing?.differenceCents ?? 0
      setConfirmation(
        `Caja cerrada. Esperado ${formatCents(result.value.closing?.expectedCents ?? 0)}, contado ${formatCents(counted)}. ${differenceLabel(diff)}.`,
      )
    })
}

function missingDependenciesWarning(): ReactNode {
  return (
    <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
      Caja no configurada. Faltan las dependencias de servicio y autenticación.
    </p>
  )
}

export function CashScreen({ cashService, auth }: CashScreenProps = {}) {
  const [phase, setPhase] = useState<Phase>('closed')
  const [openingInput, setOpeningInput] = useState('')
  const [countedInput, setCountedInput] = useState('')
  const [explanationInput, setExplanationInput] = useState('')
  const [expenseDescription, setExpenseDescription] = useState('')
  const [expenseAmountInput, setExpenseAmountInput] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<string | null>(null)

  const ctx = resolveContext(cashService, auth)

  const { session, summary, expenses, loading, setSession, setSummary, setExpenses } = useOpenSessionLoader(
    ctx.service,
    ctx.userId,
    ctx.canOpen,
    setPhase,
  )

  const isClosed = phase === 'closed'

  const handlers = createHandlers(
    { session, expenses, userId: ctx.userId, service: ctx.service },
    {
      setSession,
      setSummary,
      setExpenses,
      setOpeningInput,
      setCountedInput,
      setExplanationInput,
      setExpenseDescription,
      setExpenseAmountInput,
      setPhase,
      setFormError,
      setConfirmation,
    },
    { openingInput, countedInput, explanationInput, expenseDescription, expenseAmountInput },
  )

  if (!ctx.hasDeps) {
    return missingDependenciesWarning()
  }

  const closedView = renderClosedView(loading, openingInput, setOpeningInput, handlers.onOpen, ctx.userId)
  const openView = summary && session
    ? renderOpenView(summary, expenses, expenseDescription, setExpenseDescription, expenseAmountInput, setExpenseAmountInput, session, handlers.onAddExpense, () => {
        setFormError(null)
        setCountedInput('')
        setExplanationInput('')
        setPhase('closing')
      })
    : null
  const closingView = summary && session
    ? renderCloseView(summary.expectedCashCents, countedInput, setCountedInput, explanationInput, setExplanationInput, session, handlers.onConfirmClose)
    : null

  return renderCashScreen({
    isClosed,
    phase,
    canOpen: ctx.canOpen,
    confirmation,
    formError,
    closedView,
    openView,
    closingView,
  })
}

type ResolvedContext = {
  service: CashService
  userId: string | undefined
  canOpen: boolean
  hasDeps: boolean
}

function resolveContext(
  cashService: CashService | undefined,
  auth: Pick<AuthService, 'currentUser' | 'can'> | undefined,
): ResolvedContext {
  const service = cashService ?? ({} as CashService)
  const authService = auth ?? ({} as Pick<AuthService, 'currentUser' | 'can'>)
  const userId = authService.currentUser?.()?.id
  const canOpen = authService.can?.('open_own_cash') ?? false
  const hasDeps = !!cashService && !!auth
  return { service, userId, canOpen, hasDeps }
}

type HandlerDeps = {
  session: CashSession | null
  expenses: CashExpense[]
  userId: string | undefined
  service: CashService | undefined
}

type HandlerSetters = {
  setSession: (session: CashSession | null) => void
  setSummary: (summary: CashSessionSummary | null) => void
  setExpenses: (expenses: CashExpense[]) => void
  setOpeningInput: (value: string) => void
  setCountedInput: (value: string) => void
  setExplanationInput: (value: string) => void
  setExpenseDescription: (value: string) => void
  setExpenseAmountInput: (value: string) => void
  setPhase: (phase: Phase) => void
  setFormError: (message: string | null) => void
  setConfirmation: (message: string | null) => void
}

type HandlerInputs = {
  openingInput: string
  countedInput: string
  explanationInput: string
  expenseDescription: string
  expenseAmountInput: string
}

type CashHandlers = {
  onOpen: (event: FormEvent<HTMLFormElement>) => void
  onAddExpense: (event: FormEvent<HTMLFormElement>) => void
  onConfirmClose: (event: FormEvent<HTMLFormElement>) => void
}

function createHandlers(
  deps: HandlerDeps,
  setters: HandlerSetters,
  inputs: HandlerInputs,
): CashHandlers {
  const { session, expenses, userId, service } = deps
  const {
    setSession,
    setSummary,
    setExpenses,
    setOpeningInput,
    setCountedInput,
    setExplanationInput,
    setExpenseDescription,
    setExpenseAmountInput,
    setPhase,
    setFormError,
    setConfirmation,
  } = setters
  const { openingInput, countedInput, explanationInput, expenseDescription, expenseAmountInput } = inputs

  const onOpen = (event: FormEvent<HTMLFormElement>) =>
    handleOpen(
      event,
      userId,
      openingInput,
      service!,
      setSession,
      setSummary,
      setExpenses,
      setOpeningInput,
      setPhase,
      setFormError,
      setConfirmation,
    )

  const onAddExpense = (event: FormEvent<HTMLFormElement>) =>
    handleAddExpense(
      event,
      session,
      expenseDescription,
      expenseAmountInput,
      expenses,
      service!,
      setExpenseDescription,
      setExpenseAmountInput,
      setPhase,
      setExpenses,
      setSummary,
      setFormError,
      setConfirmation,
    )

  const onConfirmClose = (event: FormEvent<HTMLFormElement>) =>
    handleConfirmClose(
      event,
      session,
      countedInput,
      explanationInput,
      service!,
      setCountedInput,
      setExplanationInput,
      setOpeningInput,
      setSession,
      setSummary,
      setExpenses,
      setPhase,
      setFormError,
      setConfirmation,
    )

  return { onOpen, onAddExpense, onConfirmClose }
}

function renderClosedView(
  loading: boolean,
  openingInput: string,
  setOpeningInput: (value: string) => void,
  onOpen: (event: FormEvent<HTMLFormElement>) => void,
  userId: string | undefined,
): ReactNode {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-stone-900">Caja cerrada</h2>
      <p className="mt-1 text-sm text-stone-600">Ingresa el fondo para abrir el turno.</p>
      {loading ? (
        <p className="mt-4 text-sm text-stone-500">Cargando…</p>
      ) : (
        <form className="mt-4 space-y-4" onSubmit={onOpen} noValidate>
          <label htmlFor="opening-float" className="block text-sm font-medium text-stone-800">
            Monto inicial (Bs)
            <input
              id="opening-float"
              className={field}
              inputMode="decimal"
              value={openingInput}
              onChange={(e) => setOpeningInput(e.target.value)}
            />
          </label>
          <button type="submit" className={btnPrimary} disabled={!userId}>
            Abrir caja
          </button>
        </form>
      )}
    </section>
  )
}

function renderOpenView(
  summary: CashSessionSummary,
  expenses: CashExpense[],
  expenseDescription: string,
  setExpenseDescription: (value: string) => void,
  expenseAmountInput: string,
  setExpenseAmountInput: (value: string) => void,
  session: CashSession,
  onAddExpense: (event: FormEvent<HTMLFormElement>) => void,
  onClose: () => void,
): ReactNode {
  return (
    <OpenSessionBody
      summary={summary}
      expenses={expenses}
      expenseDescription={expenseDescription}
      setExpenseDescription={setExpenseDescription}
      expenseAmountInput={expenseAmountInput}
      setExpenseAmountInput={setExpenseAmountInput}
      session={session}
      onAddExpense={onAddExpense}
      onClose={onClose}
    />
  )
}

function renderCloseView(
  expectedCashCents: Cents,
  countedInput: string,
  setCountedInput: (value: string) => void,
  explanationInput: string,
  setExplanationInput: (value: string) => void,
  session: CashSession,
  onClose: (event: FormEvent<HTMLFormElement>) => void,
): ReactNode {
  return (
    <ClosePhase
      expectedCashCents={expectedCashCents}
      countedInput={countedInput}
      setCountedInput={setCountedInput}
      explanationInput={explanationInput}
      setExplanationInput={setExplanationInput}
      session={session}
      onClose={onClose}
    />
  )
}

function renderCashScreen({
  isClosed,
  phase,
  canOpen,
  confirmation,
  formError,
  closedView,
  openView,
  closingView,
}: {
  isClosed: boolean
  phase: Phase
  canOpen: boolean
  confirmation: string | null
  formError: string | null
  closedView: ReactNode
  openView: ReactNode | null
  closingView: ReactNode | null
}) {
  const body = isClosed ? closedView : phase === 'open' ? openView : closingView

  return (
    <div className="mx-auto max-w-lg">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold tracking-wide text-amber-700 uppercase">Licorería</p>
          <h1 className="mt-1 text-2xl font-semibold text-stone-900">Caja</h1>
        </div>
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
      {!canOpen ? (
        <p className="rounded-xl bg-stone-50 p-4 text-sm text-stone-700">
          No tienes permiso para abrir la caja de turno.
        </p>
      ) : null}
      {canOpen ? body : null}
    </div>
  )
}

type OpenSessionBodyProps = {
  summary: CashSessionSummary
  expenses: CashExpense[]
  expenseDescription: string
  setExpenseDescription: (value: string) => void
  expenseAmountInput: string
  setExpenseAmountInput: (value: string) => void
  session: CashSession
  onAddExpense: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}

function OpenSessionBody({
  summary,
  expenses,
  expenseDescription,
  setExpenseDescription,
  expenseAmountInput,
  setExpenseAmountInput,
  session,
  onAddExpense,
  onClose,
}: OpenSessionBodyProps) {
  const openRows: Array<{ label: string; cents: Cents; strong?: boolean }> = [
    { label: 'Fondo inicial', cents: summary.session.openingFloatCents },
    { label: 'Ventas efectivo', cents: summary.cashSalesCents },
    { label: 'Ventas QR', cents: summary.qrSalesCents },
    { label: 'Total vendido', cents: summary.totalSalesCents, strong: true },
    { label: 'Gastos de caja', cents: summary.expensesCents },
    { label: 'Efectivo esperado', cents: summary.expectedCashCents, strong: true },
  ]

  return (
    <section className="space-y-4 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-stone-900">Caja abierta</h2>
      <dl className="space-y-2 text-sm text-stone-800">
        {openRows.map((row) => (
          <div
            key={row.label}
            className={`flex justify-between gap-3${row.strong ? ' border-t border-stone-200 pt-2 font-semibold' : ''}`}
          >
            <dt>{row.label}</dt>
            <dd className={row.strong ? undefined : 'font-medium'}>{formatCents(row.cents)}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 rounded-xl border border-stone-200 p-4">
        <h3 className="text-sm font-semibold text-stone-800 mb-3">Gastos de caja</h3>
        {expenses.length === 0 ? (
          <p className="text-sm text-stone-500">Sin gastos registrados.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {expenses.map((expense) => (
              <li key={expense.id} className="flex justify-between gap-2">
                <span className="text-stone-700">{expense.description}</span>
                <span className="font-medium">{formatCents(expense.amountCents)}</span>
              </li>
            ))}
          </ul>
        )}
        <form className="mt-4 space-y-3" onSubmit={onAddExpense} noValidate>
          <div className="flex gap-2">
            <input
              id="expense-description"
              className={field}
              placeholder="Descripción del gasto"
              value={expenseDescription}
              onChange={(e) => setExpenseDescription(e.target.value)}
            />
            <input
              id="expense-amount"
              className={field}
              inputMode="decimal"
              placeholder="Bs"
              value={expenseAmountInput}
              onChange={(e) => setExpenseAmountInput(e.target.value)}
            />
            <button type="submit" className={btnPrimary} disabled={!session}>
              Agregar
            </button>
          </div>
        </form>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={btnSecondary} onClick={onClose}>
          Cerrar caja
        </button>
      </div>
    </section>
  )
}

type ClosePhaseProps = {
  expectedCashCents: Cents
  countedInput: string
  setCountedInput: (value: string) => void
  explanationInput: string
  setExplanationInput: (value: string) => void
  session: CashSession
  onClose: (event: FormEvent<HTMLFormElement>) => void
}

function ClosePhase({
  expectedCashCents,
  countedInput,
  setCountedInput,
  explanationInput,
  setExplanationInput,
  session,
  onClose,
}: ClosePhaseProps) {
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-stone-900">Cierre de caja</h2>
      <p className="mt-1 text-sm text-stone-600">
        Efectivo esperado en caja: {formatCents(expectedCashCents)}
      </p>
      <form className="mt-4 space-y-4" onSubmit={onClose} noValidate>
        <label htmlFor="counted-cash" className="block text-sm font-medium text-stone-800">
          Efectivo contado (Bs)
          <input
            id="counted-cash"
            className={field}
            inputMode="decimal"
            value={countedInput}
            onChange={(e) => setCountedInput(e.target.value)}
          />
        </label>
        <label htmlFor="closing-explanation" className="block text-sm font-medium text-stone-800">
          Explicación del arqueo
          <textarea
            id="closing-explanation"
            className={field}
            rows={3}
            value={explanationInput}
            onChange={(e) => setExplanationInput(e.target.value)}
          />
          <p className="mt-1 text-xs text-stone-500">
            Obligatoria si el contado difiere del esperado.
          </p>
        </label>
        <button type="submit" className={btnPrimary} disabled={!session}>
          Confirmar cierre
        </button>
      </form>
    </section>
  )
}
