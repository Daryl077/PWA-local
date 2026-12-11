import type { AppError, Result } from '../../../contracts/common'
import type { UserRecord } from '../../../contracts/entities'
import type { AuthService, BackupService } from '../../../contracts/services'
import type { Storage, StorageSnapshot } from '../../../contracts/storage'
import {
  backupSchema,
  migrateBackupData,
  type BackupData,
  type CurrentBackupData,
} from './backup-schema'

type ReadResult = { ok: true; value: string } | { ok: false; error: AppError }
const MAX_BACKUP_SIZE_BYTES = 50 * 1024 * 1024

export type BackupPreview = {
  exportedAt: string
  productCount: number
  saleCount: number
  userCount: number
}

export async function previewBackupFile(file: File): Promise<Result<BackupPreview>> {
  if (file.size > MAX_BACKUP_SIZE_BYTES) {
    return { ok: false, error: backupTooLargeError(file.size, MAX_BACKUP_SIZE_BYTES) }
  }
  const text = await readFileText(file)
  if (!text.ok) return { ok: false, error: text.error }
  const parsed = await parseJson(text.value)
  if (!parsed.ok) return { ok: false, error: parsed.error }
  const validated = backupSchema.safeParse(parsed.value)
  if (!validated.success) {
    return { ok: false, error: backupInvalidFormatError(validated.error.issues[0]?.message) }
  }
  const backup = migrateBackupData(validated.data)
  return {
    ok: true,
    value: {
      exportedAt: backup.exportedAt,
      productCount: backup.products.length,
      saleCount: backup.sales.length,
      userCount: backup.users.length,
    },
  }
}

/**
 * Copia de seguridad de todos los datos locales (RNF-PLA-06).
 * El hash de la contraseña nunca se exporta ni se importa: al restaurar, los
 * usuarios quedan con un hash vacío y deben volver a definir su contraseña.
 */
export class BackupServiceImpl implements BackupService {
  constructor(
    private readonly storage: Storage,
    private readonly auth: AuthService,
  ) {}

  async exportBackup(): Promise<Blob> {
    if (!this.auth.can('make_backup')) {
      throw new Error(backupNotAuthorizedError().what)
    }

    const snapshot = await this.storage.exportSnapshot()

    const backup: BackupData = {
      exportedAt: new Date().toISOString(),
      version: 3,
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
      presentations: snapshot.presentations,
      combos: snapshot.combos,
      productImages: snapshot.productImages,
    }

    const json = JSON.stringify(backup, null, 2)
    return new Blob([json], { type: 'application/json' })
  }

  async importBackup(file: File): Promise<Result<{ restoredTables: number; usersNeedingPassword: number }>> {
    if (!this.auth.can('make_backup')) {
      return { ok: false, error: backupNotAuthorizedError() }
    }
    if (file.size > MAX_BACKUP_SIZE_BYTES) {
      return { ok: false, error: backupTooLargeError(file.size, MAX_BACKUP_SIZE_BYTES) }
    }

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

    const backup = migrateBackupData(validated.data)
    const importer = await currentUserRecord(this.storage, this.auth)
    const users = buildUsersSnapshot(backup.users, importer)
    const restoredTables = countRestoredTables(backup)

    await this.storage.restoreSnapshot(toStorageSnapshot(backup, users))
    this.auth.logout()

    return {
      ok: true,
      value: {
        restoredTables,
        usersNeedingPassword: users.filter((user) => user.passwordHash === '').length,
      },
    }
  }
}

function toBackupUser(record: UserRecord) {
  return { id: record.id, name: record.name, role: record.role, active: record.active }
}

async function currentUserRecord(
  storage: Storage,
  auth: AuthService,
): Promise<UserRecord | undefined> {
  const current = auth.currentUser()
  if (!current) return undefined

  return await storage.repositories.users.get(current.id)
}

/**
 * Conserva la contraseña del importador si el respaldo trae su mismo nombre.
 * Los demás usuarios quedan sin contraseña hasta que el Dueño los restablezca.
 */
function buildUsersSnapshot(
  backupUsers: BackupData['users'],
  importer: UserRecord | undefined,
): UserRecord[] {
  const importerName = importer ? normalizeName(importer.name) : null
  let matchedImporter = false

  const users = backupUsers.map((user) => {
    if (!matchedImporter && importerName && normalizeName(user.name) === importerName) {
      matchedImporter = true
      return { ...user, passwordHash: importer?.passwordHash ?? '' }
    }

    return { ...user, passwordHash: '' }
  })

  if (!importer) return users

  const importerIndex = users.findIndex((user) => user.id === importer.id)
  if (importerIndex >= 0) {
    users[importerIndex] = importer
  } else {
    users.push(importer)
  }

  return users
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

function toStorageSnapshot(backup: CurrentBackupData, users: UserRecord[]): StorageSnapshot {
  return {
    users,
    categories: backup.categories,
    products: backup.products,
    lots: backup.lots,
    stockMovements: backup.stockMovements,
    sales: backup.sales,
    cashSessions: backup.cashSessions,
    cashExpenses: backup.cashExpenses,
    settings: backup.settings,
    suppliers: backup.suppliers,
    purchases: backup.purchases.map((purchase) => ({
      ...purchase,
      lines: purchase.lines.map((line) => ({
        ...line,
        lineTotalCents: line.lineTotalCents ?? line.quantity * line.unitCostCents,
      })),
    })),
    supplierPayments: backup.supplierPayments,
    presentations: backup.presentations,
    combos: backup.combos,
    productImages: backup.productImages,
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

function backupNotAuthorizedError(): AppError {
  return {
    code: 'NOT_AUTHORIZED',
    what: 'Solo el Dueño puede exportar o importar el respaldo.',
    why: 'La sesión actual no tiene el permiso para manejar la copia de seguridad.',
    how: 'Inicia sesión con la cuenta del Dueño y vuelve a intentarlo.',
  }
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

function backupTooLargeError(sizeBytes: number, maxBytes: number): AppError {
  return {
    code: 'BACKUP_TOO_LARGE',
    what: 'El archivo de respaldo supera el tamaño permitido.',
    why: `El archivo ocupa ${sizeBytes} bytes y el límite es ${maxBytes} bytes.`,
    how: 'Exporta un respaldo más pequeño antes de importarlo.',
  }
}
