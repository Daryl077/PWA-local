import 'fake-indexeddb/auto'
import { webcrypto } from 'node:crypto'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserRecord } from '../../../contracts/entities'
import { AuthServiceImpl, hashPassword } from '../../auth'
import { StorageImpl } from '../../../storage/storage'
import { BackupServiceImpl } from './backup-service'

const OWNER_PASSWORD = 'clave-owner'
const SELLER_PASSWORD = 'clave-beto'

function ownerRecord(passwordHash: string): UserRecord {
  return {
    id: 'owner-1',
    name: 'Ana',
    role: 'owner',
    active: true,
    passwordHash,
  }
}

let storage: StorageImpl
let auth: AuthServiceImpl
let backup: BackupServiceImpl
let ownerHash: string

beforeAll(() => {
  vi.stubGlobal('crypto', webcrypto)
})

beforeEach(async () => {
  storage = new StorageImpl()
  await storage.db.open()
  await clearAllTables(storage)

  ownerHash = await hashPassword(OWNER_PASSWORD)
  await storage.repositories.users.put(ownerRecord(ownerHash))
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

  auth = new AuthServiceImpl(storage)
  const login = await auth.login('Ana', OWNER_PASSWORD)
  expect(login.ok).toBe(true)

  backup = new BackupServiceImpl(storage, auth)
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
  await storage.db.customers.clear()
  await storage.db.customerPayments.clear()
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
    expect(parsed.version).toBe(2)
    expect(parsed.exportedAt).toMatch(/\d{4}-\d{2}-\d{2}T/)
  })

  it('devuelve un Blob con tipo application/json', async () => {
    const blob = await backup.exportBackup()
    expect(blob.type).toBe('application/json')
  })

  it('exporta venta a crédito, clientes y abonos en el formato v2', async () => {
    const customer = {
      id: 'customer-1',
      name: 'Cliente de prueba',
      phone: '70000000',
      creditLimitCents: 50000,
      creditDays: 15,
      active: true,
    }
    const sale = {
      id: 'sale-credit-1',
      cashSessionId: 'cash-1',
      sellerId: 'owner-1',
      lines: [],
      totalCents: 2500,
      payment: { type: 'credit' as const, customerId: customer.id, dueDate: '2026-12-22' },
      createdAt: '2026-12-07T10:00:00.000Z',
    }
    const payment = {
      id: 'customer-payment-1',
      customerId: customer.id,
      saleId: sale.id,
      amountCents: 1000,
      method: 'cash' as const,
      paidAt: '2026-12-07T11:00:00.000Z',
      userId: 'owner-1',
    }
    await storage.repositories.customers.put(customer)
    await storage.repositories.sales.add(sale)
    await storage.repositories.customerPayments.add(payment)

    const blob = await backup.exportBackup()
    const parsed = JSON.parse(await blob.text())

    expect(parsed.version).toBe(2)
    expect(parsed.customers).toEqual([customer])
    expect(parsed.customerPayments).toEqual([payment])
    expect(parsed.sales[0].payment).toEqual(sale.payment)

    await clearAllTables(storage)
    const imported = await backup.importBackup(await toBackupFile(blob))

    expect(imported.ok).toBe(true)
    await expect(storage.repositories.customers.list()).resolves.toEqual([customer])
    await expect(storage.repositories.customerPayments.list()).resolves.toEqual([payment])
    await expect(storage.repositories.sales.list()).resolves.toEqual([sale])
  })

  it('importa respaldo v1 sin tablas de clientes y las migra vacías', async () => {
    const exported = JSON.parse(await (await backup.exportBackup()).text())
    exported.version = 1
    delete exported.customers
    delete exported.customerPayments

    const result = await backup.importBackup(
      new File([JSON.stringify(exported)], 'respaldo-v1.json', { type: 'application/json' }),
    )

    expect(result.ok).toBe(true)
    await expect(storage.repositories.customers.list()).resolves.toEqual([])
    await expect(storage.repositories.customerPayments.list()).resolves.toEqual([])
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
    // Sin un importador en la base vacía, el Dueño del respaldo queda sin contraseña.
    expect(users[0]!.passwordHash).toBe('')
    expect(result.value.usersNeedingPassword).toBe(1)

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

  it('elimina las ventas posteriores al respaldo y deja el stock igual al respaldo', async () => {
    await addReceipt('mov-receipt-1', 10)
    await addSale('sale-1', 2)

    const blob = await backup.exportBackup()
    const file = await toBackupFile(blob)

    // El dispositivo sigue operando después de exportar el respaldo.
    await addReceipt('mov-receipt-2', 5)
    await addSale('sale-2', 3)

    const result = await backup.importBackup(file)
    expect(result.ok).toBe(true)

    const sales = await storage.repositories.sales.list()
    expect(sales.map((sale) => sale.id)).toEqual(['sale-1'])

    const movements = await storage.repositories.stockMovements.list()
    expect(movements.map((movement) => movement.id).sort()).toEqual([
      'mov-receipt-1',
      'mov-sale-1',
    ])
    expect(stockByLot(movements)).toEqual({ 'lot-1': 8 })
  })

  it('conserva el acceso del Dueño que importa desde otro dispositivo (P1-04)', async () => {
    await storage.repositories.users.put({
      id: 'seller-1',
      name: 'Beto',
      role: 'seller',
      active: true,
      passwordHash: await hashPassword(SELLER_PASSWORD),
    })
    await storage.repositories.cashSessions.put({
      id: 'cash-1',
      sellerId: 'owner-1',
      openedAt: '2026-12-01T08:00:00Z',
      openingFloatCents: 0,
    })
    await addSale('sale-e2e', 2)

    const blob = await backup.exportBackup()
    const file = await toBackupFile(blob)

    // Dispositivo nuevo: otro Dueño con el mismo nombre y otro id.
    const newPassword = 'clave-nueva'
    auth.logout()
    await clearAllTables(storage)
    await storage.repositories.users.put({
      id: 'owner-new',
      name: 'Ana',
      role: 'owner',
      active: true,
      passwordHash: await hashPassword(newPassword),
    })
    expect((await auth.login('Ana', newPassword)).ok).toBe(true)

    const result = await backup.importBackup(file)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.usersNeedingPassword).toBe(1)
    expect(auth.currentUser()).toBeNull()

    const login = await auth.login('Ana', newPassword)
    expect(login.ok).toBe(true)
    if (!login.ok) return
    expect(login.value.id).toBe('owner-1')

    const users = await storage.repositories.users.list()
    const sales = await storage.repositories.sales.list()
    const cashSessions = await storage.repositories.cashSessions.list()
    expect(users.some((user) => user.id === sales[0]!.sellerId)).toBe(true)
    expect(users.some((user) => user.id === cashSessions[0]!.sellerId)).toBe(true)

    auth.logout()
    const sellerLogin = await auth.login('Beto', SELLER_PASSWORD)
    expect(sellerLogin.ok).toBe(false)
    if (!sellerLogin.ok) {
      expect(sellerLogin.error.code).toBe('ACCOUNT_NEEDS_PASSWORD_RESET')
      expect(sellerLogin.error.what).toBe(
        'Esta cuenta necesita que el Dueño restablezca su contraseña.',
      )
    }
  })
})

async function addReceipt(id: string, quantity: number): Promise<void> {
  await storage.repositories.stockMovements.add({
    id,
    productId: 'prod-1',
    lotId: 'lot-1',
    occurredAt: '2026-12-01T12:00:00Z',
    userId: 'owner-1',
    type: 'receipt',
    quantity,
  })
}

async function addSale(id: string, quantity: number): Promise<void> {
  await storage.repositories.sales.add({
    id,
    cashSessionId: 'cash-1',
    sellerId: 'owner-1',
    lines: [
      {
        productId: 'prod-1',
        lotId: 'lot-1',
        quantity,
        unitPriceCents: 1000,
        unitCostCents: 600,
      },
    ],
    totalCents: quantity * 1000,
    payment: { type: 'cash', receivedCents: quantity * 1000, changeCents: 0 },
    createdAt: '2026-12-01T12:01:00Z',
  })
  await storage.repositories.stockMovements.add({
    id: `mov-${id}`,
    productId: 'prod-1',
    lotId: 'lot-1',
    occurredAt: '2026-12-01T12:01:00Z',
    userId: 'owner-1',
    type: 'sale',
    quantity,
    saleId: id,
  })
}

function stockByLot(
  movements: Awaited<ReturnType<StorageImpl['repositories']['stockMovements']['list']>>,
): Record<string, number> {
  const stock: Record<string, number> = {}
  for (const movement of movements) {
    const delta =
      movement.type === 'receipt'
        ? movement.quantity
        : movement.type === 'sale'
          ? -movement.quantity
          : movement.type === 'waste'
            ? -movement.quantity
            : movement.delta
    stock[movement.lotId] = (stock[movement.lotId] ?? 0) + delta
  }
  return stock
}
