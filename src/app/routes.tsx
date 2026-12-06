import { CashScreen } from '../features/cash'
import { SalesScreen } from '../features/sales'
import { InventoryRoute } from './InventoryRoute'
import type { AppRoute } from './types'

/**
 * Tabla de rutas de la aplicación.
 * Para agregar una nueva pantalla marcadora, basta una sola línea.
 */
export const defaultRoutes: readonly AppRoute[] = [
  { path: '#/inventario', label: 'Inventario', title: 'Inventario', action: 'view_stock', group: 'primary', render: (ctx) => <InventoryRoute {...ctx} /> },
  { path: '#/vender', label: 'Vender', title: 'Punto de venta', action: 'sell', group: 'primary', render: () => <SalesScreen /> },
  { path: '#/caja', label: 'Caja', title: 'Caja', action: 'open_own_cash', group: 'primary', render: () => <CashScreen /> },
  { path: '#/respaldo', label: 'Respaldo', title: 'Respaldo', action: 'make_backup', group: 'admin' },
] as const

/** Alias conservado para no romper imports existentes. */
export const routes = defaultRoutes
