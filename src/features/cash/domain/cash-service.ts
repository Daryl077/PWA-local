import { z } from 'zod'

import type { AppError, Id, IsoDateTime, Result } from '../../../contracts/common'
import type { CashExpense, CashSession } from '../../../contracts/entities'
import type { AuthService, CashService, CashSessionSummary } from '../../../contracts/services'
import type { Repositories, Storage } from '../../../contracts/storage'
import { formatCents } from '../../../shared/money'

export type CashServiceOptions = {
  now?: () => IsoDateTime
  newId?: () => Id
}

class CashTransactionFailure extends Error {
  constructor(readonly appError: AppError) {
    super(appError.what)
  }
}

/**
 * Caja por turno real sobre Storage y AuthService (RF-CAJ-01, RF-CAJ-02,
 * RF-CAJ-03, R-08).
 * - Un solo turno abierto por vendedor.
 *   Esperado en efectivo = fondo inicial + ventas en efectivo - gastos de caja.
 *   Las ventas por QR no suman al efectivo físico esperado.
 *   Si differenceCents !== 0, la explicación es obligatoria al cerrar.
 */
export class CashServiceImpl implements CashService {
  private readonly now: () => IsoDateTime
  private readonly newId: () => Id

  constructor(
    private readonly storage: Storage,
    private readonly auth: AuthService,
    options: CashServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date().toISOString())
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID())
  }

  async getOpenSession(sellerId: Id): Promise<CashSession | null> {
    const sessions = await this.storage.repositories.cashSessions.list()
    return (sessions.find((s) => s.sellerId === sellerId && !s.closedAt) ?? null)
  }

  async openSession(sellerId: Id, openingFloatCents: number): Promise<Result<CashSession>> {
    const user = this.auth.currentUser()
    if (!user || !this.auth.can('open_own_cash') || user.id !== sellerId) {
      return { ok: false, error: notAuthorizedError() }
    }

    const parsed = openSessionInputSchema.safeParse({ openingFloatCents })
    if (!parsed.success) {
      return { ok: false, error: validationError(parsed.error.issues[0]?.message) }
    }

    const session: CashSession = {
      id: this.newId(),
      sellerId,
      openedAt: this.now(),
      openingFloatCents: parsed.data.openingFloatCents,
    }

    try {
      return await this.storage.transaction(async (repositories) => {
        const openSession = (await repositories.cashSessions.list()).find(
          (current) => current.sellerId === sellerId && !current.closedAt,
        )
        if (openSession) throw new CashTransactionFailure(sessionAlreadyOpenError())

        await repositories.cashSessions.put(session)
        return { ok: true, value: session }
      })
    } catch (error) {
      return { ok: false, error: this.transactionError(error) }
    }
  }

  async addExpense(input: {
    cashSessionId: Id
    amountCents: number
    description: string
  }): Promise<Result<CashExpense>> {
    const user = this.auth.currentUser()
    if (!user || !this.auth.can('open_own_cash')) {
      return { ok: false, error: notAuthorizedError() }
    }

    const session = await this.storage.repositories.cashSessions.get(input.cashSessionId)
    if (!session) return { ok: false, error: sessionNotFoundError() }
    if (session.closedAt) return { ok: false, error: sessionAlreadyClosedError() }
    if (session.sellerId !== user.id) {
      return { ok: false, error: notSessionOwnerError() }
    }

    const parsed = addExpenseInputSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: validationError(parsed.error.issues[0]?.message) }
    }

    const expense: CashExpense = {
      id: this.newId(),
      cashSessionId: input.cashSessionId,
      amountCents: parsed.data.amountCents,
      description: parsed.data.description,
      createdAt: this.now(),
    }

    await this.storage.transaction(async (repos) => {
      await repos.cashExpenses.add(expense)
    })

    return { ok: true, value: expense }
  }

  async listExpenses(cashSessionId: Id): Promise<CashExpense[]> {
    const user = this.auth.currentUser()
    if (!user || !this.auth.can('open_own_cash')) {
      return []
    }

    const session = await this.storage.repositories.cashSessions.get(cashSessionId)
    if (!session || session.sellerId !== user.id) {
      return []
    }

    const all = await this.storage.repositories.cashExpenses.list()
    return all.filter((e) => e.cashSessionId === cashSessionId)
  }

  async getSessionSummary(cashSessionId: Id): Promise<Result<CashSessionSummary>> {
    const user = this.auth.currentUser()
    if (!user || !this.auth.can('open_own_cash')) {
      return { ok: false, error: notAuthorizedError() }
    }

    const session = await this.storage.repositories.cashSessions.get(cashSessionId)
    if (!session) return { ok: false, error: sessionNotFoundError() }
    if (session.sellerId !== user.id) {
      return { ok: false, error: notSessionOwnerError() }
    }

    return {
      ok: true,
      value: await this.buildSessionSummary(session, this.storage.repositories),
    }
  }

  private async buildSessionSummary(
    session: CashSession,
    repositories: Repositories,
  ): Promise<CashSessionSummary> {
    const [sales, expenses, customerPayments] = await Promise.all([
      repositories.sales.list(),
      repositories.cashExpenses.list(),
      repositories.customerPayments.list(),
    ])

    const sessionSales = sales.filter((sale) => sale.cashSessionId === session.id)
    const cashSalesCents = sessionSales
      .filter((sale) => sale.payment.type === 'cash')
      .reduce((sum, sale) => sum + sale.totalCents, 0)
    const qrSalesCents = sessionSales
      .filter((sale) => sale.payment.type === 'qr')
      .reduce((sum, sale) => sum + sale.totalCents, 0)
    const creditSalesCents = sessionSales
      .filter((sale) => sale.payment.type === 'credit')
      .reduce((sum, sale) => sum + sale.totalCents, 0)
    const customerPaymentsCashCents = customerPayments
      .filter((payment) => payment.method === 'cash' && isPaymentInSession(payment.paidAt, session))
      .reduce((sum, payment) => sum + payment.amountCents, 0)
    const totalSalesCents = cashSalesCents + qrSalesCents + creditSalesCents
    const expensesCents = expenses
      .filter((expense) => expense.cashSessionId === session.id)
      .reduce((sum, expense) => sum + expense.amountCents, 0)
    const expectedCashCents =
      session.openingFloatCents + cashSalesCents + customerPaymentsCashCents - expensesCents

    return {
      session,
      cashSalesCents,
      qrSalesCents,
      totalSalesCents,
      expensesCents,
      expectedCashCents,
      creditSalesCents,
      customerPaymentsCashCents,
    }
  }

  async closeSession(input: {
    cashSessionId: Id
    countedCents: number
    explanation?: string
  }): Promise<Result<CashSession>> {
    const user = this.auth.currentUser()
    if (!user || !this.auth.can('open_own_cash')) {
      return { ok: false, error: notAuthorizedError() }
    }

    const parsed = closeSessionInputSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: validationError(parsed.error.issues[0]?.message) }
    }

    try {
      return await this.storage.transaction(async (repositories) => {
        const session = await repositories.cashSessions.get(input.cashSessionId)
        if (!session) throw new CashTransactionFailure(sessionNotFoundError())
        if (session.closedAt) throw new CashTransactionFailure(sessionAlreadyClosedError())
        if (session.sellerId !== user.id) {
          throw new CashTransactionFailure(notSessionOwnerError())
        }

        const summary = await this.buildSessionSummary(session, repositories)
        const differenceCents = parsed.data.countedCents - summary.expectedCashCents
        const explanation = parsed.data.explanation ?? ''
        if (differenceCents !== 0 && !explanation) {
          throw new CashTransactionFailure(explanationRequiredError(differenceCents))
        }

        const closedSession: CashSession = {
          ...session,
          closedAt: this.now(),
          closing: {
            countedCents: parsed.data.countedCents,
            expectedCents: summary.expectedCashCents,
            differenceCents,
            explanation,
          },
        }

        await repositories.cashSessions.put(closedSession)
        return { ok: true, value: closedSession }
      })
    } catch (error) {
      return { ok: false, error: this.transactionError(error) }
    }
  }

  private transactionError(error: unknown): AppError {
    if (error instanceof CashTransactionFailure) return error.appError

    return {
      code: 'STORAGE_ERROR',
      what: 'No se pudo actualizar la caja.',
      why: 'Falló el almacenamiento local durante la operación.',
      how: 'Vuelve a intentarlo. Si el problema continúa, reinicia la aplicación.',
    }
  }
}

function isPaymentInSession(paidAt: IsoDateTime, session: CashSession): boolean {
  return paidAt >= session.openedAt && (session.closedAt === undefined || paidAt <= session.closedAt)
}

const openSessionInputSchema = z.object({
  openingFloatCents: z.number().int().nonnegative(),
})

const addExpenseInputSchema = z.object({
  cashSessionId: z.string(),
  amountCents: z.number().int().positive(),
  description: z.string().min(1, 'La descripción no puede estar vacía').trim().nonempty(),
})

const closeSessionInputSchema = z.object({
  cashSessionId: z.string(),
  countedCents: z.number().int().nonnegative(),
  explanation: z.string().trim().optional(),
})

function notAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'No se puede operar la caja.',
    why: 'No hay una sesión de usuario activa o el usuario no tiene permiso.',
    how: 'Inicia sesión con un vendedor o dueño activo y vuelve a intentarlo.',
  }
}

function sessionAlreadyOpenError(): AppError {
  return {
    code: 'SESSION_ALREADY_OPEN',
    what: 'Ya hay un turno abierto para este vendedor.',
    why: 'Solo se permite un turno abierto por vendedor al mismo tiempo.',
    how: 'Cierra el turno abierto antes de abrir otro.',
  }
}

function sessionNotFoundError(): AppError {
  return {
    code: 'CASH_SESSION_NOT_FOUND',
    what: 'No se encontró la sesión de caja.',
    why: 'La sesión de caja indicada no existe en este dispositivo.',
    how: 'Verifica el identificador de la sesión y vuelve a intentarlo.',
  }
}

function sessionAlreadyClosedError(): AppError {
  return {
    code: 'CASH_SESSION_CLOSED',
    what: 'La sesión de caja ya está cerrada.',
    why: 'No se pueden registrar gastos ni cerrar una sesión que ya fue cerrada.',
    how: 'Abre una nueva sesión de caja si necesitas seguir operando.',
  }
}

function explanationRequiredError(differenceCents: number): AppError {
  return {
    code: 'EXPLANATION_REQUIRED',
    what: 'La explicación del arqueo es obligatoria.',
    why: `El efectivo contado difiere del esperado en ${formatCents(Math.abs(differenceCents))}.`,
    how: 'Escribe una explicación del motivo de la diferencia y vuelve a cerrar.',
  }
}

function notSessionOwnerError(): AppError {
  return {
    code: 'NOT_SESSION_OWNER',
    what: 'No es el dueño de esta sesión de caja.',
    why: 'La sesión de caja pertenece a otro vendedor.',
    how: 'Operar solo sobre sesiones de caja propias.',
  }
}

function validationError(message: string | undefined): AppError {
  return {
    code: 'VALIDATION_ERROR',
    what: 'Datos inválidos.',
    why: message ?? 'El valor no cumple con las reglas de validación.',
    how: 'Corrige el valor e inténtalo de nuevo.',
  }
}
