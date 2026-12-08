import type { AuthService } from '../contracts/services'
import type { Storage } from '../contracts/storage'
import { BackupServiceImpl } from '../features/backup'
import { CashServiceImpl } from '../features/cash'
import { InventoryServiceImpl } from '../features/inventory'
import { PurchasesServiceImpl } from '../features/purchases'
import { ReportsServiceImpl } from '../features/reports'
import { CustomersServiceImpl, SalesServiceImpl } from '../features/sales'
import { todayInLaPaz } from '../shared/dates'
import type { AppServices } from './types'

/**
 * Arma los servicios reales del shell (T-024). Todos comparten el mismo
 * `Storage` y el mismo `AuthService`; así una venta, su caja y su stock ven
 * exactamente los mismos datos y permisos.
 */
export function createAppServices(storage: Storage, auth: AuthService): AppServices {
  const inventory = new InventoryServiceImpl(storage, auth)
  const cash = new CashServiceImpl(storage, auth)
  const customers = new CustomersServiceImpl(storage, auth)

  return {
    storage,
    auth,
    inventory,
    cash,
    customers,
    sales: new SalesServiceImpl(storage, inventory, cash, auth),
    backup: new BackupServiceImpl(storage, auth),
    reports: new ReportsServiceImpl({ storage, auth }),
    purchases: new PurchasesServiceImpl(storage, auth, inventory),
    getToday: () => todayInLaPaz(),
  }
}
