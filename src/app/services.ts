import type { AuthService } from '../contracts/services'
import type { Storage } from '../contracts/storage'
import { applyMigrations, readUserVersion } from '../storage/sqlite/migrations'
import { SqliteStorage } from '../storage/sqlite/sqlite-storage'
import { WorkerDriver } from '../storage/sqlite/worker-driver'
import { BackupServiceImpl } from '../features/backup'
import { CashServiceImpl } from '../features/cash'
import { InventoryServiceImpl } from '../features/inventory'
import { PurchasesServiceImpl } from '../features/purchases'
import { ReportsServiceImpl } from '../features/reports'
import { SalesServiceImpl } from '../features/sales'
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

  return {
    storage,
    auth,
    inventory,
    cash,
    sales: new SalesServiceImpl(storage, inventory, cash, auth),
    backup: new BackupServiceImpl(storage, auth),
    reports: new ReportsServiceImpl({ storage, auth }),
    purchases: new PurchasesServiceImpl(storage, auth, inventory),
    getToday: () => todayInLaPaz(),
  }
}

export async function openAppStorage(): Promise<{ storage: SqliteStorage; schemaVersion: number }> {
  const driver = await WorkerDriver.open()
  try {
    await applyMigrations(driver)
    const schemaVersion = await readUserVersion(driver)
    return { storage: new SqliteStorage(driver), schemaVersion }
  } catch (error) {
    await driver.close()
    throw error
  }
}
