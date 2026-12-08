import { SellersScreen } from '../features/auth'
import { CashScreen } from '../features/cash'
import { InventoryScreen } from '../features/inventory'
import { PurchasesScreen } from '../features/purchases'
import { ReportsScreen } from '../features/reports'
import { CustomersScreen, SalesScreen } from '../features/sales'
import { BackupRoute } from './BackupRoute'
import type { AppRoute, RouteContext } from './types'

const missingServiceClasses =
  'mx-auto max-w-lg rounded-lg bg-amber-50 p-4 text-sm text-amber-900'

function missingServiceNotice(section: string) {
  return (
    <p role="alert" className={missingServiceClasses}>
      No se pudo abrir {section}. Faltan servicios internos de la aplicación. Cierra sesión y
      vuelve a entrar para intentarlo otra vez.
    </p>
  )
}

function resolveAuth(ctx: RouteContext) {
  return ctx.auth ?? ctx.services?.auth
}

function resolveToday(ctx: RouteContext) {
  return ctx.today ?? ctx.services?.getToday()
}

/**
 * Tabla de rutas de la aplicación (T-024).
 * Cada ruta declara el permiso que la muestra y la pantalla real que la atiende.
 */
export const defaultRoutes: readonly AppRoute[] = [
  {
    path: '#/vender',
    label: 'Vender',
    title: 'Punto de venta',
    action: 'sell',
    group: 'primary',
    render: (ctx) => {
      if (!ctx.services) return missingServiceNotice('Vender')

      return (
        <SalesScreen
          inventoryService={ctx.services.inventory}
          salesService={ctx.services.sales}
          customersService={ctx.services.customers}
          cashService={ctx.services.cash}
          sellerId={ctx.user.id}
        />
      )
    },
  },
  {
    path: '#/caja',
    label: 'Caja',
    title: 'Caja',
    action: 'open_own_cash',
    group: 'primary',
    render: (ctx) => {
      const auth = ctx.auth ?? { currentUser: () => ctx.user, can: ctx.can }
      if (!ctx.services?.cash) return missingServiceNotice('Caja')

      return <CashScreen cashService={ctx.services.cash} auth={auth} />
    },
  },
  {
    path: '#/inventario',
    label: 'Inventario',
    title: 'Inventario',
    action: 'view_stock',
    group: 'primary',
    render: (ctx) => {
      const auth = resolveAuth(ctx)
      const today = resolveToday(ctx)
      if (!ctx.services?.inventory || !auth || !today) return missingServiceNotice('Inventario')

      return (
        <InventoryScreen inventoryService={ctx.services.inventory} auth={auth} today={today} />
      )
    },
  },
  {
    path: '#/clientes',
    label: 'Clientes',
    title: 'Clientes',
    action: 'manage_purchases',
    group: 'admin',
    render: (ctx) => {
      const auth = resolveAuth(ctx)
      if (!ctx.services?.customers || !auth) return missingServiceNotice('Clientes')

      return <CustomersScreen auth={auth} customers={ctx.services.customers} />
    },
  },
  {
    path: '#/compras',
    label: 'Compras',
    title: 'Compras',
    action: 'manage_purchases',
    group: 'admin',
    render: (ctx) => {
      const auth = resolveAuth(ctx)
      const today = resolveToday(ctx)
      if (!ctx.services?.purchases || !ctx.services.inventory || !auth || !today) {
        return missingServiceNotice('Compras')
      }

      return (
        <PurchasesScreen
          purchasesService={ctx.services.purchases}
          inventoryService={ctx.services.inventory}
          auth={auth}
          today={today}
        />
      )
    },
  },
  {
    path: '#/reportes',
    label: 'Reportes',
    title: 'Reportes',
    action: 'view_reports',
    group: 'admin',
    render: (ctx) => {
      const auth = resolveAuth(ctx)
      const today = resolveToday(ctx)
      if (!ctx.services?.reports || !auth || !today) return missingServiceNotice('Reportes')

      return <ReportsScreen auth={auth} reports={ctx.services.reports} today={today} />
    },
  },
  {
    path: '#/vendedores',
    label: 'Vendedores',
    title: 'Vendedores',
    action: 'manage_sellers',
    group: 'admin',
    render: (ctx) => {
      const auth = resolveAuth(ctx)
      if (!auth) return missingServiceNotice('Vendedores')

      return <SellersScreen auth={auth} />
    },
  },
  {
    path: '#/respaldo',
    label: 'Respaldo',
    title: 'Respaldo',
    action: 'make_backup',
    group: 'admin',
    render: (ctx) => <BackupRoute {...ctx} />,
  },
] as const

/** Alias conservado para no romper imports existentes. */
export const routes = defaultRoutes
