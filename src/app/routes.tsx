import type { ReactNode } from 'react'

import type { UserInfo } from '../contracts/entities'
import type { Action } from '../contracts/services'

export type RouteContext = {
  user: UserInfo
  can: (action: Action) => boolean
}

export type AppRoute = {
  path: string
  label: string
  title: string
  action: Action
  group?: 'primary' | 'admin'
  render?: (ctx: RouteContext) => ReactNode
}

/**
 * Tabla de rutas de la aplicación.
 * Para agregar una nueva pantalla marcadora, basta una sola línea.
 */
export const routes: readonly AppRoute[] = [
  { path: '#/vender', label: 'Vender', title: 'Punto de venta', action: 'sell', group: 'primary' },
  { path: '#/inventario', label: 'Inventario', title: 'Inventario', action: 'view_stock', group: 'primary' },
  { path: '#/caja', label: 'Caja', title: 'Caja', action: 'open_own_cash', group: 'primary' },
  { path: '#/compras', label: 'Compras', title: 'Compras', action: 'receive_lot', group: 'admin' },
  { path: '#/reportes', label: 'Reportes', title: 'Reportes', action: 'view_reports', group: 'admin' },
  { path: '#/vendedores', label: 'Vendedores', title: 'Vendedores', action: 'manage_sellers', group: 'admin' },
  { path: '#/respaldo', label: 'Respaldo', title: 'Respaldo', action: 'make_backup', group: 'admin' },
] as const
