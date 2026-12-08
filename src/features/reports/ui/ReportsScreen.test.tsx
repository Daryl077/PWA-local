import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { UserInfo } from '../../../contracts/entities'
import type { Action, AuthService } from '../../../contracts/services'
import type { CustomerReceivable, ReportsService } from '../../../contracts/services'
import { createReportsFake } from '../fake'
import { ReportsScreen } from './ReportsScreen'

const OWNER: UserInfo = { id: 'owner-1', name: 'Ana Dueña', role: 'owner', active: true }
const SELLER: UserInfo = { id: 'seller-1', name: 'Luis Vende', role: 'seller', active: true }

function authFor(user: UserInfo): Pick<AuthService, 'can' | 'currentUser'> {
  return {
    currentUser: () => user,
    can: (action: Action) => (action === 'view_reports' ? user.role === 'owner' : true),
  }
}

describe('ReportsScreen: acceso del Dueño (RF-RPT-01, R-07)', () => {
  it('el Dueño ve las vistas de reporte', () => {
    const reports = createReportsFake()
    render(
      <ReportsScreen auth={authFor(OWNER)} reports={reports} today="2026-12-05" />,
    )

    expect(screen.getByRole('heading', { name: 'Reportes del Dueño' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Turnos del día' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ganancias por producto' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mermas y vencimientos' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cuentas por cobrar' })).toBeTruthy()
  })

  it('consulta y muestra el saldo por rangos de antigüedad (RF-RPT-03)', async () => {
    const receivable: CustomerReceivable = {
      customerId: 'customer-1',
      customerName: 'Cliente frecuente',
      outstandingCents: 12345,
      aging: {
        days0To30Cents: 2500,
        days31To60Cents: 3000,
        days61To90Cents: 4000,
        over90DaysCents: 2845,
      },
    }
    const reports: ReportsService = {
      ...createReportsFake(),
      getReceivables: vi.fn(async () => ({ ok: true as const, value: [receivable] })),
    }
    render(<ReportsScreen auth={authFor(OWNER)} reports={reports} today="2026-12-05" />)

    fireEvent.click(screen.getByRole('button', { name: 'Cuentas por cobrar' }))

    expect(await screen.findByText('Cliente frecuente')).toBeInTheDocument()
    expect(screen.getByText('Saldo pendiente: Bs 123,45')).toBeInTheDocument()
    expect(screen.getByText('0–30 días: Bs 25,00')).toBeInTheDocument()
    expect(screen.getByText('31–60 días: Bs 30,00')).toBeInTheDocument()
    expect(screen.getByText('61–90 días: Bs 40,00')).toBeInTheDocument()
    expect(screen.getByText('Más de 90 días: Bs 28,45')).toBeInTheDocument()
    await waitFor(() => expect(reports.getReceivables).toHaveBeenCalledWith('2026-12-05'))
  })

  it('un Vendedor solo ve el aviso de permiso y ningún reporte', () => {
    render(
      <ReportsScreen
        auth={authFor(SELLER)}
        reports={createReportsFake({ user: SELLER })}
        today="2026-12-05"
      />,
    )

    expect(screen.getByRole('alert').textContent).toContain('Solo el Dueño')
    expect(screen.queryByRole('button', { name: 'Turnos del día' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Cuentas por cobrar' })).toBeNull()
    expect(screen.queryByText('Ganancias y márgenes por producto')).toBeNull()
  })
})
