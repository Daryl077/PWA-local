import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'

import type { UserRecord } from '../../../contracts/entities'
import { StorageImpl } from '../../../storage/storage'
import { BackupServiceImpl } from './backup-service'

const OWNER_PASSWORD_HASH = 'hash-falso-owner'

function ownerRecord(): UserRecord {
  return {
    id: 'owner-1',
    name: 'Ana',
    role: 'owner',
    active: true,
    passwordHash: OWNER_PASSWORD_HASH,
  }
}

let storage: StorageImpl
let backup: BackupServiceImpl

beforeEach(async () => {
  storage = new StorageImpl()
  await storage.db.open()
  await clearAllTables(storage)

  await storage.repositories.users.put(ownerRecord())
  await storage.repositories.categories.put({
    id: 'cat-1',
    name: 'Bebidas',
    expiryAlertDays: 7,
  })
  await storage.repositories.products.put({
    id: 'prod-1',
    name: 'Cerveza',
    categoryId: 'cat-1',
    priceCents: 1000,
    costCents: 600,
    minStock: 5,
    isFavorite: true,
    active: true,
  })
  await storage.repositories.lots.put({
    id: 'lot-1',
    productId: 'prod-1',
    expiryDate: '2027-12-31',
    unitCostCents: 600,
    receivedAt: '2026-01-01T00:00:00Z',
  })

  backup = new BackupServiceImpl(storage)
})

async function clearAllTables(storage: StorageImpl): Promise<void> {
  await storage.db.users.clear()
  await storage.db.categories.clear()
  await storage.db.products.clear()
  await storage.db.lots.clear()
  await storage.db.stockMovements.clear()
  await storage.db.sales.clear()
  await storage.db.cashSessions.clear()
  await storage.db.cashExpenses.clear()
  await storage.db.settings.clear()
  await storage.db.suppliers.clear()
  await storage.db.purchases.clear()
  await storage.db.supplierPayments.clear()
}

async function toBackupFile(blob: Blob): Promise<File> {
  return new File([await blob.arrayBuffer()], 'respaldo.json', {
    type: 'application/json',
  })
}

describe('BackupService: exportar', () => {
  it('genera JSON con todas las tablas y excluye passwordHash de los usuarios', async () => {
    const blob = await backup.exportBackup()
    const text = await blob.text()
    const parsed = JSON.parse(text)

    expect(text).not.toContain('passwordHash')
    expect(parsed.users).toEqual([{ id: 'owner-1', name: 'Ana', role: 'owner', active: true }])
    expect(parsed.categories[0].name).toBe('Bebidas')
    expect(parsed.products[0].name).toBe('Cerveza')
    expect(parsed.lots[0].id).toBe('lot-1')
    expect(parsed.version).toBe(1)
    expect(parsed.exportedAt).toMatch(/\d{4}-\d{2}-\d{2}T/)
  })

  it('devuelve un Blob con tipo application/json', async () => {
    const blob = await backup.exportBackup()
    expect(blob.type).toBe('application/json')
  })
})

describe('BackupService: importar', () => {
  it('importa en una BD vacía y conserva los datos sin passwordHash', async () => {
    const blob = await backup.exportBackup()
    const file = await toBackupFile(blob)

    // Simula un dispositivo nuevo: vacía la BD antes de importar.
    await clearAllTables(storage)

    const result = await backup.importBackup(file)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.restoredTables).toBeGreaterThan(0)

    const users = await storage.repositories.users.list()
    expect(users).toHaveLength(1)
    expect(
      users.map((user) => ({ id: user.id, name: user.name, role: user.role, active: user.active })),
    ).toEqual([{ id: 'owner-1', name: 'Ana', role: 'owner', active: true }])
    // El hash de la contraseña no se restauró (queda un marcador vacío, no el original).
    expect(users[0]!.passwordHash).not.toBe(OWNER_PASSWORD_HASH)

    const products = await storage.repositories.products.list()
    expect(products).toHaveLength(1)
    expect(products[0]!.name).toBe('Cerveza')
    expect(products[0]!.costCents).toBe(600)

    const lots = await storage.repositories.lots.list()
    expect(lots).toHaveLength(1)
    expect(lots[0]!.expiryDate).toBe('2027-12-31')
  })

  it('rechaza un archivo que no es JSON con un mensaje claro', async () => {
    const file = new File(['no es json'], 'respaldo.json', { type: 'application/json' })
    const result = await backup.importBackup(file)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('BACKUP_JSON_INVALID')
      expect(result.error.what).not.toBe('')
      expect(result.error.why).not.toBe('')
      expect(result.error.how).not.toBe('')
    }
  })

  it('rechaza un JSON con estructura inválida con un mensaje claro', async () => {
    const file = new File([JSON.stringify({ foo: 'bar' })], 'respaldo.json', {
      type: 'application/json',
    })
    const result = await backup.importBackup(file)

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('BACKUP_INVALID_FORMAT')
      expect(result.error.what).not.toBe('')
      expect(result.error.how).not.toBe('')
    }
  })
})
