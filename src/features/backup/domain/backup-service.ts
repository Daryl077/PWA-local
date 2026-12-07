import type { AppError, Result } from '../../../contracts/common'
import type { UserRecord } from '../../../contracts/entities'
import type { BackupService } from '../../../contracts/services'
import type { Storage, StorageSnapshot } from '../../../contracts/storage'
import { backupSchema, type BackupData } from './backup-schema'

const PLACEHOLDER_PASSWORD_HASH = ''

type ReadResult = { ok: true; value: string } | { ok: false; error: AppError }

/**
 * Copia de seguridad de todos los datos locales (RNF-PLA-06).
 * El hash de la contraseña nunca se exporta ni se importa: al restaurar, los
 * usuarios quedan con un hash vacío y deben volver a definir su contraseña.
 */
export class BackupServiceImpl implements BackupService {
  constructor(private readonly storage: Storage) {}

  async exportBackup(): Promise<Blob> {
    const snapshot = await this.storage.exportSnapshot()

    const backup: BackupData = {
      exportedAt: new Date().toISOString(),
      version: 1,
      users: snapshot.users.map(toBackupUser),
      categories: snapshot.categories,
      products: snapshot.products,
      lots: snapshot.lots,
      stockMovements: snapshot.stockMovements,
      sales: snapshot.sales,
      cashSessions: snapshot.cashSessions,
      cashExpenses: snapshot.cashExpenses,
      settings: snapshot.settings,
      suppliers: snapshot.suppliers,
      purchases: snapshot.purchases,
      supplierPayments: snapshot.supplierPayments,
    }

    const json = JSON.stringify(backup, null, 2)
    return new Blob([json], { type: 'application/json' })
  }

  async importBackup(file: File): Promise<Result<{ restoredTables: number }>> {
    const text = await readFileText(file)
    if (!text.ok) return { ok: false, error: text.error }

    const parsed = await parseJson(text.value)
    if (!parsed.ok) return { ok: false, error: parsed.error }

    const validated = backupSchema.safeParse(parsed.value)
    if (!validated.success) {
      return {
        ok: false,
        error: backupInvalidFormatError(validated.error.issues[0]?.message),
      }
    }

    const restoredTables = countRestoredTables(validated.data)
    await this.storage.restoreSnapshot(toStorageSnapshot(validated.data))
    return { ok: true, value: { restoredTables } }
  }
}

function toBackupUser(record: UserRecord) {
  return { id: record.id, name: record.name, role: record.role, active: record.active }
}

function toStorageSnapshot(backup: BackupData): StorageSnapshot {
  return {
    users: backup.users.map((user) => ({
      ...user,
      passwordHash: PLACEHOLDER_PASSWORD_HASH,
    })),
    categories: backup.categories,
    products: backup.products,
    lots: backup.lots,
    stockMovements: backup.stockMovements,
    sales: backup.sales,
    cashSessions: backup.cashSessions,
    cashExpenses: backup.cashExpenses,
    settings: backup.settings,
    suppliers: backup.suppliers,
    purchases: backup.purchases,
    supplierPayments: backup.supplierPayments,
  }
}

async function readFileText(file: File): Promise<ReadResult> {
  try {
    return { ok: true, value: await file.text() }
  } catch {
    return { ok: false, error: backupReadError() }
  }
}

async function parseJson(text: string): Promise<ReadResult> {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false, error: backupJsonInvalidError() }
  }
}

export function countRestoredTables(backup: BackupData): number {
  return Object.values(backup).filter(
    (value) => Array.isArray(value) && value.length > 0,
  ).length
}

export function backupReadError(): AppError {
  return {
    code: 'BACKUP_READ_ERROR',
    what: 'No se pudo leer el archivo de respaldo.',
    why: 'El archivo no se pudo abrir o está dañado.',
    how: 'Elige otro archivo de respaldo exportado por esta aplicación.',
  }
}

export function backupJsonInvalidError(): AppError {
  return {
    code: 'BACKUP_JSON_INVALID',
    what: 'El archivo no es un respaldo válido.',
    why: 'El contenido no es un JSON que la aplicación pueda leer.',
    how: 'Usa un archivo exportado por esta aplicación y vuelve a intentarlo.',
  }
}

export function backupInvalidFormatError(detail?: string): AppError {
  return {
    code: 'BACKUP_INVALID_FORMAT',
    what: 'El respaldo tiene un formato no reconocido.',
    why: detail ?? 'La estructura del archivo no coincide con un respaldo de la licorería.',
    how: 'Exporta de nuevo el respaldo desde la aplicación y vuelve a importarlo.',
  }
}
