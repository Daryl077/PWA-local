import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { UserInfo } from '../../../contracts/entities'
import type { Action, AuthService } from '../../../contracts/services'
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
  it('el Dueño ve las tres vistas de reporte', () => {
    render(
      <ReportsScreen auth={authFor(OWNER)} reports={createReportsFake()} today="2026-12-05" />,
    )

    expect(screen.getByRole('heading', { name: 'Reportes del Dueño' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Turnos del día' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ganancias por producto' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mermas y vencimientos' })).toBeTruthy()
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
    expect(screen.queryByText('Ganancias y márgenes por producto')).toBeNull()
  })
})
