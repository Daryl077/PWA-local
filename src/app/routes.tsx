import type { ReactNode } from 'react'
import type { UserInfo } from '../contracts/entities'
import type { Action } from '../contracts/services'
import { CashScreen } from '../features/cash'
import { SalesScreen } from '../features/sales'
import { InventoryRoute } from './InventoryRoute'

export type RouteContext = {
  user: UserInfo
  can: (action: Action) => boolean
}

export type AppRoute = {
  path: string
  label: string
  title: string
  action: Action
  render?: (ctx: RouteContext) => ReactNode
}

/**
 * Tabla de rutas de la aplicación.
 * Para agregar una nueva pantalla marcadora, basta una sola línea.
 */
export const routes: readonly AppRoute[] = [
  { path: '#/inventario', label: 'Inventario', title: 'Inventario', action: 'view_stock', render: (ctx) => <InventoryRoute {...ctx} /> },
  { path: '#/vender', label: 'Vender', title: 'Punto de venta', action: 'sell', render: () => <SalesScreen /> },
  { path: '#/caja', label: 'Caja', title: 'Caja', action: 'open_own_cash', render: () => <CashScreen /> },
  { path: '#/respaldo', label: 'Respaldo', title: 'Respaldo', action: 'make_backup' },
] as const
