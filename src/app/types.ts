import type { ReactNode } from 'react'

import type { IsoDate } from '../contracts/common'
import type { UserInfo } from '../contracts/entities'
import type {
  Action,
  AuthService,
  BackupService,
  CashService,
  CustomersService,
  InventoryService,
  PurchasesService,
  ReportsService,
  SalesService,
} from '../contracts/services'
import type { Storage } from '../contracts/storage'

/** Servicios reales que comparten el shell de la aplicación (T-024). */
export type AppServices = {
  storage: Storage
  auth: AuthService
  inventory: InventoryService
  cash: CashService
  customers: CustomersService
  sales: SalesService
  backup: BackupService
  reports: ReportsService
  purchases: PurchasesService
  getToday: () => IsoDate
}

/** Dónde se muestra la ruta: navegación principal o sección del Dueño. */
export type RouteGroup = 'primary' | 'admin'

/**
 * Datos que recibe cada pantalla. `auth`, `services` y `today` son opcionales
 * de forma temporal hasta que el integrador cierre el shell (Agente 4).
 */
export type RouteContext = {
  user: UserInfo
  can: (action: Action) => boolean
  auth?: AuthService
  services?: AppServices
  today?: IsoDate
  onLogout?: (message?: string) => void
  onAutoLockMinutesChange?: (minutes: number) => void
}

/** Una ruta de la aplicación con su permiso y su pantalla. */
export type AppRoute = {
  path: string
  label: string
  title: string
  action: Action
  group: RouteGroup
  render?: (ctx: RouteContext) => ReactNode
}
