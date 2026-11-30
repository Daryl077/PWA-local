import type { AppError, Id, Result } from '../../../contracts/common'
import type { UserRecord } from '../../../contracts/entities'
import type { BackupService } from '../../../contracts/services'
import type { AppendOnlyRepository, Repositories, Storage } from '../../../contracts/storage'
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
    const repos = this.storage.repositories

    const users = (await repos.users.list()).map(toBackupUser)
    const categories = await repos.categories.list()
    const products = await repos.products.list()
    const lots = await repos.lots.list()
    const stockMovements = await repos.stockMovements.list()
    const sales = await repos.sales.list()
    const cashSessions = await repos.cashSessions.list()
    const cashExpenses = await repos.cashExpenses.list()
    const settings = await repos.settings.list()
    const suppliers = await repos.suppliers.list()
    const purchases = await repos.purchases.list()
    const supplierPayments = await repos.supplierPayments.list()

    const backup: BackupData = {
      exportedAt: new Date().toISOString(),
      version: 1,
      users,
      categories,
      products,
      lots,
      stockMovements,
      sales,
      cashSessions,
      cashExpenses,
      settings,
      suppliers,
      purchases,
      supplierPayments,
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

    const restoredTables = await restoreInTransaction(this.storage, validated.data)
    return { ok: true, value: { restoredTables } }
  }
}

function toBackupUser(record: UserRecord) {
  return { id: record.id, name: record.name, role: record.role, active: record.active }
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

async function restoreInTransaction(storage: Storage, backup: BackupData): Promise<number> {
  return await storage.transaction(async (repos: Repositories) => {
    await replaceRepositoryTables(repos, backup)
    await appendRepositoryTables(repos, backup)
    return countRestoredTables(backup)
  })
}

async function replaceRepositoryTables(repos: Repositories, backup: BackupData): Promise<void> {
  await clearRepository(repos.users)
  await clearRepository(repos.categories)
  await clearRepository(repos.products)
  await clearRepository(repos.lots)
  await clearRepository(repos.cashSessions)
  await clearRepository(repos.settings)
  await clearRepository(repos.suppliers)
  await clearRepository(repos.purchases)

  const usersWithHash = backup.users.map((user) => ({
    ...user,
    passwordHash: PLACEHOLDER_PASSWORD_HASH,
  }))

  await putAll(repos.users, usersWithHash)
  await putAll(repos.categories, backup.categories)
  await putAll(repos.products, backup.products)
  await putAll(repos.lots, backup.lots)
  await putAll(repos.cashSessions, backup.cashSessions)
  await putAll(repos.settings, backup.settings)
  await putAll(repos.suppliers, backup.suppliers)
  await putAll(repos.purchases, backup.purchases)
}

async function putAll<T>(repository: { put: (item: T) => Promise<void> }, items: T[]): Promise<void> {
  for (const item of items) await repository.put(item)
}

async function appendRepositoryTables(repos: Repositories, backup: BackupData): Promise<void> {
  await addMissing(repos.stockMovements, backup.stockMovements)
  await addMissing(repos.sales, backup.sales)
  await addMissing(repos.cashExpenses, backup.cashExpenses)
  await addMissing(repos.supplierPayments, backup.supplierPayments)
}

async function addMissing<T extends { id: Id }>(
  repository: AppendOnlyRepository<T>,
  items: T[],
): Promise<void> {
  const existing = new Set((await repository.list()).map((item) => item.id))
  for (const item of items) {
    if (!existing.has(item.id)) await repository.add(item)
  }
}

export function countRestoredTables(backup: BackupData): number {
  return Object.values(backup).filter(
    (value) => Array.isArray(value) && value.length > 0,
  ).length
}

async function clearRepository<T extends { id: Id }>(repository: {
  list: () => Promise<T[]>
  delete: (id: Id) => Promise<void>
}): Promise<void> {
  for (const item of await repository.list()) await repository.delete(item.id)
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
