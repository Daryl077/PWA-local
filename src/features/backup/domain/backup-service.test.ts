import { webcrypto } from 'node:crypto'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { UserRecord } from '../../../contracts/entities'
import type { StorageSnapshot } from '../../../contracts/storage'
import { AuthServiceImpl, hashPassword } from '../../auth'
import { createTestSqliteStorage } from '../../../storage/sqlite/testing'
import type { SqliteStorage } from '../../../storage/sqlite/sqlite-storage'
import { validateBackupIntegrity, type BackupData } from './backup-schema'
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

let storage: SqliteStorage
let auth: AuthServiceImpl
let backup: BackupServiceImpl
let ownerHash: string

beforeAll(() => {
  vi.stubGlobal('crypto', webcrypto)
})

beforeEach(async () => {
  storage = await createTestSqliteStorage()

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

afterEach(async () => {
  await storage.close()
})

async function clearAllTables(storage: SqliteStorage): Promise<void> {
  const emptySnapshot: StorageSnapshot = {
    users: [], categories: [], products: [], lots: [], stockMovements: [], sales: [],
    cashSessions: [], cashExpenses: [], settings: [], suppliers: [], purchases: [],
    supplierPayments: [], presentations: [], combos: [], productImages: [],
  }
  await storage.restoreSnapshot(emptySnapshot)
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
    expect(parsed.version).toBe(3)
    expect(parsed.exportedAt).toMatch(/\d{4}-\d{2}-\d{2}T/)
  })

  it('devuelve un Blob con tipo application/json', async () => {
    const blob = await backup.exportBackup()
    expect(blob.type).toBe('application/json')
  })

  it('exporta y restaura presentaciones, combos e imágenes JPEG validadas', async () => {
    const payload = JSON.parse(await (await backup.exportBackup()).text())
    payload.presentations = [{ id: 'presentation-1', productId: 'prod-1', name: 'Caja x12', unitsPerPresentation: 12, priceCents: 15000, active: true }]
    payload.combos = [{ id: 'combo-1', name: 'Combo', priceCents: 9000, active: true, components: [{ productId: 'prod-1', quantity: 1 }] }]
    payload.productImages = [{ id: 'image-1', productId: 'prod-1', mimeType: 'image/jpeg', dataBase64: '/9j/4AAQSkZJRg==', createdAt: '2026-12-07T10:00:00.000Z' }]

    const result = await backup.importBackup(new File([JSON.stringify(payload)], 'respaldo.json', { type: 'application/json' }))

    expect(result.ok).toBe(true)
    await expect(storage.repositories.presentations.list()).resolves.toEqual(payload.presentations)
    await expect(storage.repositories.combos.list()).resolves.toEqual(payload.combos)
    await expect(storage.repositories.productImages.list()).resolves.toEqual(payload.productImages)
  })

  it('importa un respaldo viejo con un combo de precio 0', async () => {
    const payload = JSON.parse(await (await backup.exportBackup()).text())
    payload.combos = [{ id: 'combo-1', name: 'Combo', priceCents: 0, active: true, components: [{ productId: 'prod-1', quantity: 1 }] }]

    const result = await backup.importBackup(new File([JSON.stringify(payload)], 'respaldo.json', { type: 'application/json' }))

    expect(result.ok).toBe(true)
    await expect(storage.repositories.combos.list()).resolves.toEqual(payload.combos)
  })

  it.each([
    { mimeType: 'image/png', dataBase64: '/9j/4AAQSkZJRg==' },
    { mimeType: 'image/jpeg', dataBase64: 'no es base64' },
  ])('rechaza imágenes con MIME o base64 inválido', async (image) => {
    const payload = JSON.parse(await (await backup.exportBackup()).text())
    payload.productImages = [{ id: 'bad-image', productId: 'prod-1', ...image, createdAt: '2026-12-07T10:00:00.000Z' }]

    const result = await backup.importBackup(new File([JSON.stringify(payload)], 'respaldo.json', { type: 'application/json' }))

    expect(result.ok).toBe(false)
  })

  it('acepta respaldos donde productImages[i].id coincide con productId', async () => {
    const payload = JSON.parse(await (await backup.exportBackup()).text())
    payload.productImages = [{ id: 'prod-1', productId: 'prod-1', mimeType: 'image/jpeg', dataBase64: '/9j/4AAQSkZJRg==', createdAt: '2026-12-07T10:00:00.000Z' }]

    const result = await backup.importBackup(new File([JSON.stringify(payload)], 'respaldo-imagen-id-producto.json', { type: 'application/json' }))

    expect(result.ok).toBe(true)
    await expect(storage.repositories.productImages.get('prod-1')).resolves.toEqual(payload.productImages[0])
  })

  it('migra un respaldo v1 al formato actual', async () => {
    const exported = JSON.parse(await (await backup.exportBackup()).text())
    exported.version = 1
    delete exported.presentations
    delete exported.combos
    delete exported.productImages
    exported.sales = exported.sales.map((sale: { lines: Array<Record<string, unknown>> }) => ({
      ...sale,
      lines: sale.lines.map((line) => Object.fromEntries(
        Object.entries(line).filter(([key]) => key !== 'type' && key !== 'stockMovementIds'),
      )),
    }))

    const result = await backup.importBackup(
      new File([JSON.stringify(exported)], 'respaldo-v1.json', { type: 'application/json' }),
    )

    expect(result.ok).toBe(true)
    await auth.login('Ana', OWNER_PASSWORD)
    expect(JSON.parse(await (await backup.exportBackup()).text()).version).toBe(3)
  })

  it('migra un respaldo v2 sin clientes al formato actual', async () => {
    const exported = JSON.parse(await (await backup.exportBackup()).text())
    exported.version = 2
    exported.customers = []
    exported.customerPayments = []
    delete exported.presentations
    delete exported.combos
    delete exported.productImages
    exported.sales = exported.sales.map((sale: { lines: Array<Record<string, unknown>> }) => ({
      ...sale,
      lines: sale.lines.map((line) => Object.fromEntries(
        Object.entries(line).filter(([key]) => key !== 'type' && key !== 'stockMovementIds'),
      )),
    }))

    const result = await backup.importBackup(
      new File([JSON.stringify(exported)], 'respaldo-v2.json', { type: 'application/json' }),
    )

    expect(result.ok).toBe(true)
    await auth.login('Ana', OWNER_PASSWORD)
    expect(JSON.parse(await (await backup.exportBackup()).text()).version).toBe(3)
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

  it('rechaza centavos fraccionarios y entrega un error completo', async () => {
    const exported = JSON.parse(await (await backup.exportBackup()).text())
    exported.products[0].priceCents = 1000.5

    const result = await backup.importBackup(
      new File([JSON.stringify(exported)], 'fraccionario.json', { type: 'application/json' }),
    )

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('BACKUP_INVALID_FORMAT')
      expect(result.error.what).not.toBe('')
      expect(result.error.why).not.toBe('')
      expect(result.error.how).not.toBe('')
    }
  })

  it('rechaza importes negativos en el respaldo', async () => {
    const exported = JSON.parse(await (await backup.exportBackup()).text())
    exported.products[0].costCents = -1

    const result = await backup.importBackup(
      new File([JSON.stringify(exported)], 'negativo.json', { type: 'application/json' }),
    )

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('BACKUP_INVALID_FORMAT')
  })

  it('rechaza fechas de vencimiento imposibles y más de un Dueño activo', async () => {
    const invalidExpiry = JSON.parse(await (await backup.exportBackup()).text())
    invalidExpiry.lots[0].expiryDate = '2026-02-30'
    const expiryResult = await backup.importBackup(
      new File([JSON.stringify(invalidExpiry)], 'vencimiento-imposible.json', { type: 'application/json' }),
    )
    expect(expiryResult.ok).toBe(false)

    const multipleOwners = JSON.parse(await (await backup.exportBackup()).text())
    multipleOwners.users.push({ id: 'owner-2', name: 'Otro', role: 'owner', active: true })
    const ownerResult = await backup.importBackup(
      new File([JSON.stringify(multipleOwners)], 'dos-duenos.json', { type: 'application/json' }),
    )
    expect(ownerResult.ok).toBe(false)
  })

  it('rechaza referencias rotas y versiones que no soporta', async () => {
    const exported = JSON.parse(await (await backup.exportBackup()).text())
    exported.stockMovements.push({
      id: 'movement-broken-reference',
      type: 'receipt',
      productId: 'prod-1',
      lotId: 'missing-lot',
      occurredAt: '2026-12-01T12:00:00.000Z',
      userId: 'owner-1',
      quantity: 1,
    })

    const brokenReference = await backup.importBackup(
      new File([JSON.stringify(exported)], 'referencia-rota.json', { type: 'application/json' }),
    )
    expect(brokenReference.ok).toBe(false)
    if (!brokenReference.ok) expect(brokenReference.error.code).toBe('BACKUP_INVALID_FORMAT')

    const unknownVersion = JSON.parse(await (await backup.exportBackup()).text())
    unknownVersion.version = 99
    const unsupported = await backup.importBackup(
      new File([JSON.stringify(unknownVersion)], 'version-desconocida.json', { type: 'application/json' }),
    )
    expect(unsupported.ok).toBe(false)
    if (!unsupported.ok) expect(unsupported.error.code).toBe('BACKUP_INVALID_FORMAT')
  })

  it('rechaza IDs duplicados dentro de la misma colección y totales que no suman las líneas', async () => {
    const duplicateIds = JSON.parse(await (await backup.exportBackup()).text())
    duplicateIds.products.push({ ...duplicateIds.products[0] })
    const duplicateResult = await backup.importBackup(
      new File([JSON.stringify(duplicateIds)], 'ids-duplicados.json', { type: 'application/json' }),
    )
    expect(duplicateResult.ok).toBe(false)

    const duplicateImages = JSON.parse(await (await backup.exportBackup()).text())
    duplicateImages.productImages = [
      { id: 'prod-1', productId: 'prod-1', mimeType: 'image/jpeg', dataBase64: '/9j/4AAQSkZJRg==', createdAt: '2026-12-07T10:00:00.000Z' },
      { id: 'prod-1', productId: 'prod-1', mimeType: 'image/jpeg', dataBase64: '/9j/4AAQSkZJRg==', createdAt: '2026-12-07T10:05:00.000Z' },
    ]
    const duplicateImageResult = await backup.importBackup(
      new File([JSON.stringify(duplicateImages)], 'imagenes-duplicadas.json', { type: 'application/json' }),
    )
    expect(duplicateImageResult.ok).toBe(false)
    if (!duplicateImageResult.ok) {
      expect(duplicateImageResult.error.code).toBe('BACKUP_INVALID_FORMAT')
      expect(duplicateImageResult.error.why).toContain('se repite en el respaldo')
    }

    const baseBackup = JSON.parse(await (await backup.exportBackup()).text()) as BackupData
    const withCollectionWithoutId = {
      ...baseBackup,
      extraWithoutId: [{ label: 'sin identificador' }],
    } as unknown as BackupData
    expect(validateBackupIntegrity(withCollectionWithoutId)).toEqual([])

    await addReceipt('movement-integrity', 5)
    await addSale('sale-integrity', 1)
    const wrongTotal = JSON.parse(await (await backup.exportBackup()).text())
    wrongTotal.sales[0].totalCents += 1
    const totalResult = await backup.importBackup(
      new File([JSON.stringify(wrongTotal)], 'total-incorrecto.json', { type: 'application/json' }),
    )
    expect(totalResult.ok).toBe(false)
    if (!totalResult.ok) expect(totalResult.error.code).toBe('BACKUP_INVALID_FORMAT')
  })

  it('rechaza archivos mayores a 50 MB antes de leerlos', async () => {
    const oversizedFile = {
      size: 50 * 1024 * 1024 + 1,
      text: vi.fn(async () => '{}'),
    } as unknown as File

    const result = await backup.importBackup(oversizedFile)

    expect(result.ok).toBe(false)
    expect(oversizedFile.text).not.toHaveBeenCalled()
    if (!result.ok) {
      expect(result.error.code).toBe('BACKUP_TOO_LARGE')
      expect(result.error.what).not.toBe('')
      expect(result.error.why).not.toBe('')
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
  if (!(await storage.repositories.cashSessions.get('cash-1'))) {
    await storage.repositories.cashSessions.put({
      id: 'cash-1',
      sellerId: 'owner-1',
      openedAt: '2026-12-01T10:00:00.000Z',
      openingFloatCents: 0,
    })
  }
  await storage.transaction(async (repos) => {
    await repos.sales.add({
      id,
      cashSessionId: 'cash-1',
      sellerId: 'owner-1',
      lines: [
        {
          type: 'product',
          productId: 'prod-1',
          lotId: 'lot-1',
          quantity,
          unitPriceCents: 1000,
          unitCostCents: 600,
          stockMovementIds: [`mov-${id}`],
        },
      ],
      totalCents: quantity * 1000,
      payment: { type: 'cash', receivedCents: quantity * 1000, changeCents: 0 },
      createdAt: '2026-12-01T12:01:00Z',
    })
    await repos.stockMovements.add({
      id: `mov-${id}`,
      productId: 'prod-1',
      lotId: 'lot-1',
      occurredAt: '2026-12-01T12:01:00Z',
      userId: 'owner-1',
      type: 'sale',
      quantity,
      saleId: id,
    })
  })
}

function stockByLot(
  movements: Awaited<ReturnType<SqliteStorage['repositories']['stockMovements']['list']>>,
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
