import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { UserInfo } from '../../../contracts/entities'
import type { Action, AuthService } from '../../../contracts/services'
import { createReportsFake } from '../fake'
import { ReportsScreen } from './ReportsScreen'

const OWNER: UserInfo = { id: 'owner-1', name: 'Ana Dueña', role: 'owner', active: true }
const SELLER: UserInfo = { id: 'seller-1', name: 'Luis Vende', role: 'seller', active: true }

function authFor(user: UserInfo): Pick<AuthService, 'can' | 'currentUser'> {
  return { currentUser: () => user, can: (action: Action) => action === 'view_reports' && user.role === 'owner' }
}

describe('ReportsScreen: acceso del Dueño (RF-RPT-01, R-07)', () => {
  it('muestra solo las vistas vigentes de reporte', () => {
    render(<ReportsScreen auth={authFor(OWNER)} reports={createReportsFake()} today="2026-12-05" />)
    expect(screen.getByRole('heading', { name: 'Reportes del Dueño' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Turnos del día' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ganancias por producto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mermas y vencimientos' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cuentas por cobrar' })).not.toBeInTheDocument()
  })

  it('carga automáticamente las tres pestañas y usa la fecha actual sin pedirla (RF-RPT-01)', async () => {
    const reports = createReportsFake()
    const wasteReport = vi.spyOn(reports, 'getWasteAndExpiryReport')
    render(<ReportsScreen auth={authFor(OWNER)} reports={reports} today="2026-12-05" />)

    expect(await screen.findByText(/No hay turnos/)).toBeInTheDocument()
    expect(screen.queryByText('Cargando turnos…')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Ganancias por producto' }))
    expect(await screen.findByText('No hay ventas en el período.')).toBeInTheDocument()
    expect(screen.queryByText('Cargando ganancias…')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Mermas y vencimientos' }))
    expect(await screen.findByText('Sin mermas registradas en el período.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Hoy')).not.toBeInTheDocument()
    expect(screen.queryByText('Cargando mermas y vencimientos…')).not.toBeInTheDocument()

    await waitFor(() => {
      expect(wasteReport).toHaveBeenCalledWith('2026-12-05', '2026-12-05', '2026-12-05')
    })
  })

  it('oculta reportes al Vendedor', () => {
    render(<ReportsScreen auth={authFor(SELLER)} reports={createReportsFake({ user: SELLER })} today="2026-12-05" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Solo el Dueño')
    expect(screen.queryByRole('button', { name: 'Turnos del día' })).not.toBeInTheDocument()
  })
})
