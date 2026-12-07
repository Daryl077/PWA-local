import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { CashService } from '../../../contracts/services'
import { CashScreen } from './cash-screen'

function createMockService(): CashService & {
  openSessionCalls: Array<{ sellerId: string; openingFloatCents: number }>
  addExpenseCalls: Array<{ cashSessionId: string; amountCents: number; description: string }>
} {
  let session: { id: string; sellerId: string; openedAt: string; openingFloatCents: number; closedAt?: string; closing?: { countedCents: number; expectedCents: number; differenceCents: number; explanation: string } } | null = null
  const expenses: Array<{ id: string; cashSessionId: string; amountCents: number; description: string; createdAt: string }> = []
  const openSessionCalls: Array<{ sellerId: string; openingFloatCents: number }> = []
  const addExpenseCalls: Array<{ cashSessionId: string; amountCents: number; description: string }> = []

  return {
    setPreloadedSession(s: { id: string; sellerId: string; openedAt: string; openingFloatCents: number }) {
      session = s
    },
    async getOpenSession(sellerId: string) {
      return session && session.sellerId === sellerId && !session.closedAt ? session : null
    },
    async openSession(sellerId: string, openingFloatCents: number) {
      openSessionCalls.push({ sellerId, openingFloatCents })
      if (session && !session.closedAt) {
        return { ok: false, error: { code: 'SESSION_ALREADY_OPEN', what: '', why: '', how: '' } }
      }
      session = {
        id: 'session-1',
        sellerId,
        openedAt: new Date().toISOString(),
        openingFloatCents,
      }
      return { ok: true, value: session }
    },
    async addExpense(input) {
      addExpenseCalls.push(input)
      if (!session || session.closedAt) {
        return { ok: false, error: { code: 'CASH_SESSION_NOT_FOUND', what: '', why: '', how: '' } }
      }
      const expense = {
        id: 'expense-1',
        cashSessionId: input.cashSessionId,
        amountCents: input.amountCents,
        description: input.description,
        createdAt: new Date().toISOString(),
      }
      expenses.push(expense)
      return { ok: true, value: expense }
    },
    async listExpenses(cashSessionId: string) {
      return expenses.filter((e) => e.cashSessionId === cashSessionId)
    },
    async getSessionSummary(cashSessionId: string) {
      if (!session || session.id !== cashSessionId) {
        return { ok: false, error: { code: 'CASH_SESSION_NOT_FOUND', what: '', why: '', how: '' } }
      }
      return {
        ok: true,
        value: {
          session,
          cashSalesCents: 135_00,
          qrSalesCents: 45_00,
          creditSalesCents: 60_00,
          customerPaymentsCashCents: 25_00,
          totalSalesCents: 240_00,
          expensesCents: 0,
          expectedCashCents: 20_000 + 135_00 + 25_00,
        },
      }
    },
    async closeSession(input) {
      if (!session || session.closedAt) {
        return { ok: false, error: { code: 'CASH_SESSION_CLOSED', what: '', why: '', how: '' } }
      }
      const differenceCents = input.countedCents - 155_00
      if (differenceCents !== 0 && !input.explanation) {
        return { ok: false, error: { code: 'EXPLANATION_REQUIRED', what: '', why: '', how: '' } }
      }
      session.closedAt = new Date().toISOString()
      session.closing = {
        countedCents: input.countedCents,
        expectedCents: 155_00,
        differenceCents,
        explanation: input.explanation ?? '',
      }
      return { ok: true, value: session }
    },
    openSessionCalls,
    addExpenseCalls,
  } as CashService & {
    openSessionCalls: Array<{ sellerId: string; openingFloatCents: number }>
    addExpenseCalls: Array<{ cashSessionId: string; amountCents: number; description: string }>
  }
}

function createMockAuth() {
  return {
    currentUser: () => ({ id: 'seller-1', name: 'Beto', role: 'seller' as const, active: true }),
    can: (action: string) => action === 'open_own_cash',
  }
}

describe('CashScreen (RF-CAJ-01, RF-CAJ-02, RF-CAJ-03, R-08)', () => {
  it('abre un turno con fondo inicial y muestra el resumen', async () => {
    const service = createMockService()
    const auth = createMockAuth()
    render(<CashScreen cashService={service} auth={auth} />)

    const input = await screen.findByLabelText('Monto inicial (Bs)')
    fireEvent.change(input, { target: { value: '200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))

    await waitFor(() => {
      expect(screen.getAllByText('Bs 200,00')).toHaveLength(2)
    })
    expect(service.openSessionCalls).toHaveLength(1)
    expect(service.openSessionCalls[0]).toEqual({ sellerId: 'seller-1', openingFloatCents: 20_000 })
  })

  it('no permite abrir dos turnos para el mismo vendedor', async () => {
    const service = createMockService()
    const auth = createMockAuth()
    render(<CashScreen cashService={service} auth={auth} />)

    const input = await screen.findByLabelText('Monto inicial (Bs)')
    fireEvent.change(input, { target: { value: '200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
    await waitFor(() => {
      expect(screen.getAllByText('Bs 200,00')).toHaveLength(2)
    })

    // El UI no permite abrir otro turno mientras hay uno abierto;
    // el servicio lo rechaza directamente.
    const duplicate = await service.openSession('seller-1', 30_000)
    expect(duplicate.ok).toBe(false)
    if (!duplicate.ok) expect(duplicate.error.code).toBe('SESSION_ALREADY_OPEN')
    expect(service.openSessionCalls).toHaveLength(2)
  })

  it('registra un gasto de caja y lo muestra en la lista', async () => {
    const service = createMockService()
    const auth = createMockAuth()
    render(<CashScreen cashService={service} auth={auth} />)

    const input = await screen.findByLabelText('Monto inicial (Bs)')
    fireEvent.change(input, { target: { value: '200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
    await waitFor(() => {
      expect(screen.getAllByText('Bs 200,00')).toHaveLength(2)
    })

    fireEvent.change(screen.getByPlaceholderText('Descripción del gasto'), {
      target: { value: 'Gasto de prueba' },
    })
    fireEvent.change(screen.getByPlaceholderText('Bs'), {
      target: { value: '45,00' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }))

    await waitFor(() => {
      expect(screen.getByText('Gasto de prueba')).toBeInTheDocument()
      expect(screen.getAllByText('Bs 45,00')).toHaveLength(2)
    })
    expect(service.addExpenseCalls).toHaveLength(1)
    expect(service.addExpenseCalls[0]!.description).toBe('Gasto de prueba')
  })

  it('cierre con diferencia exige explicación obligatoria', async () => {
    const service = createMockService()
    const auth = createMockAuth()
    render(<CashScreen cashService={service} auth={auth} />)

    const input = await screen.findByLabelText('Monto inicial (Bs)')
    fireEvent.change(input, { target: { value: '200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
    await waitFor(() => {
      expect(screen.getAllByText('Bs 200,00')).toHaveLength(2)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar caja' }))

    fireEvent.change(screen.getByLabelText('Efectivo contado (Bs)'), {
      target: { value: '150,00' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cierre' }))

    await waitFor(() => {
      expect(screen.getByText(/explicación/i)).toBeInTheDocument()
    })
  })

  it('cierre cuadrado sin explicación se acepta', async () => {
    const service = createMockService()
    const auth = createMockAuth()
    render(<CashScreen cashService={service} auth={auth} />)

    const input = await screen.findByLabelText('Monto inicial (Bs)')
    fireEvent.change(input, { target: { value: '200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
    await waitFor(() => {
      expect(screen.getAllByText('Bs 200,00')).toHaveLength(2)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar caja' }))

    fireEvent.change(screen.getByLabelText('Efectivo contado (Bs)'), {
      target: { value: '155,00' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cierre' }))

    await waitFor(() => {
      expect(screen.getByText(/^Caja cerrada\./)).toBeInTheDocument()
    })
  })

  it('cierre con diferencia y explicación se acepta', async () => {
    const service = createMockService()
    const auth = createMockAuth()
    render(<CashScreen cashService={service} auth={auth} />)

    const input = await screen.findByLabelText('Monto inicial (Bs)')
    fireEvent.change(input, { target: { value: '200' } })
    fireEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
    await waitFor(() => {
      expect(screen.getAllByText('Bs 200,00')).toHaveLength(2)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar caja' }))

    fireEvent.change(screen.getByLabelText('Efectivo contado (Bs)'), {
      target: { value: '150,00' },
    })
    fireEvent.change(screen.getByLabelText(/Explicación del arqueo/), {
      target: { value: 'Error de cambio dado a cliente' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cierre' }))

    await waitFor(() => {
      expect(screen.getByText(/^Caja cerrada\./)).toBeInTheDocument()
    })
  })

  it('muestra caja abierta cuando ya hay una sesión al montar', async () => {
    const service = createMockService() as unknown as CashService & {
      setPreloadedSession: (s: { id: string; sellerId: string; openedAt: string; openingFloatCents: number }) => void
    }
    service.setPreloadedSession({
      id: 'session-1',
      sellerId: 'seller-1',
      openedAt: new Date().toISOString(),
      openingFloatCents: 20_000,
    })
    const auth = createMockAuth()
    render(<CashScreen cashService={service} auth={auth} />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Caja abierta' })).toBeInTheDocument()
    })
    expect(screen.queryByRole('heading', { name: 'Caja cerrada' })).not.toBeInTheDocument()
    expect(screen.getByText('Bs 200,00')).toBeInTheDocument()
    expect(screen.getByText('Ventas a crédito')).toBeInTheDocument()
    expect(screen.getByText('Bs 60,00')).toBeInTheDocument()
    expect(screen.getByText('Abonos en efectivo')).toBeInTheDocument()
    expect(screen.getByText('Bs 25,00')).toBeInTheDocument()
  })
})
