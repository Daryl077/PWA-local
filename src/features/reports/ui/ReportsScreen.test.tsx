import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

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

  it('oculta reportes al Vendedor', () => {
    render(<ReportsScreen auth={authFor(SELLER)} reports={createReportsFake({ user: SELLER })} today="2026-12-05" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Solo el Dueño')
    expect(screen.queryByRole('button', { name: 'Turnos del día' })).not.toBeInTheDocument()
  })
})
