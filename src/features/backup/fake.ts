import type { Result } from '../../contracts/common'
import type { BackupService } from '../../contracts/services'
import { backupSchema, type BackupData } from './domain/backup-schema'
import {
  backupInvalidFormatError,
  backupJsonInvalidError,
  backupReadError,
  countRestoredTables,
} from './domain/backup-service'

/**
 * Versión en memoria de BackupService para pruebas de otros módulos.
 * Almacena el respaldo en una variable y valida las importaciones con el mismo
 * esquema Zod que el servicio real.
 */
export function createBackupFake(initial?: Partial<BackupData>): BackupService {
  let store: BackupData = emptyBackupData(initial)

  return {
    async exportBackup(): Promise<Blob> {
      const users = store.users.map((user) => ({
        id: user.id,
        name: user.name,
        role: user.role,
        active: user.active,
      }))
      const json = JSON.stringify({ ...store, users }, null, 2)
      return new Blob([json], { type: 'application/json' })
    },

    async importBackup(file: File): Promise<Result<{ restoredTables: number; usersNeedingPassword: number }>> {
      let text: string
      try {
        text = await file.text()
      } catch {
        return { ok: false, error: backupReadError() }
      }

      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch {
        return { ok: false, error: backupJsonInvalidError() }
      }

      const validated = backupSchema.safeParse(parsed)
      if (!validated.success) {
        return { ok: false, error: backupInvalidFormatError(validated.error.issues[0]?.message) }
      }

      store = validated.data
      return {
        ok: true,
        value: {
          restoredTables: countRestoredTables(validated.data),
          usersNeedingPassword: validated.data.users.length,
        },
      }
    },
  }
}

function emptyBackupData(initial?: Partial<BackupData>): BackupData {
  const empty: BackupData = {
    exportedAt: new Date().toISOString(),
    version: 1,
    users: [],
    categories: [],
    products: [],
    lots: [],
    stockMovements: [],
    sales: [],
    cashSessions: [],
    cashExpenses: [],
    settings: [],
    suppliers: [],
    purchases: [],
    supplierPayments: [],
  }
  return { ...empty, ...initial }
}
