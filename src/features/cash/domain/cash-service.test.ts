// @vitest-environment node
// Web Crypto (crypto.subtle) y fake-indexeddb no existen en jsdom.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Cents, Id } from '../../../contracts/common'
import type { Sale, UserRecord } from '../../../contracts/entities'
import type { Repositories } from '../../../contracts/storage'
import { formatCents } from '../../../shared/money'
import { StorageImpl } from '../../../storage/storage'
import { AuthServiceImpl, hashPassword } from '../../auth'
import { LotInventoryServiceImpl } from '../../inventory'
import { SalesServiceImpl } from '../../sales'
import { CashServiceImpl } from './cash-service'

const PASSWORD = 'clave-segura'

let storage: StorageImpl
let auth: AuthServiceImpl
let cash: CashServiceImpl
let sellerId: Id

async function loginSeller(name: string): Promise<void> {
  const passwordHash = await hashPassword(PASSWORD)
  const record: UserRecord = {
    id: globalThis.crypto.randomUUID(),
    name,
    role: 'seller',
    active: true,
    passwordHash,
  }
  await storage.repositories.users.put(record)
  const result = await auth.login(name, PASSWORD)
  if (!result.ok) throw new Error('No se pudo hacer login en la prueba')
  sellerId = result.value.id
}

beforeEach(async () => {
  storage = new StorageImpl()
  await storage.db.open()
  await storage.db.users.clear()
  await storage.db.cashSessions.clear()
  await storage.db.cashExpenses.clear()
  await storage.db.sales.clear()
  await storage.db.customerPayments.clear()
  await storage.db.categories.clear()
  await storage.db.products.clear()
  await storage.db.lots.clear()
  await storage.db.stockMovements.clear()
  auth = new AuthServiceImpl(storage)
  cash = new CashServiceImpl(storage, auth)
})

afterEach(() => {
  storage.db.close()
})

describe('CashService: apertura de turno (RF-CAJ-01)', () => {
  it('abre un turno y devuelve la sesión con el fondo inicial', async () => {
    await loginSeller('Beto')

    const result = await cash.openSession(sellerId, 20_000)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.openingFloatCents).toBe(20_000)
    expect(result.value.closedAt).toBeUndefined()
    expect(result.value.sellerId).toBe(sellerId)

    const open = await cash.getOpenSession(sellerId)
    expect(open?.id).toBe(result.value.id)
  })

  it('no permite abrir dos turnos abiertos al mismo vendedor', async () => {
    await loginSeller('Beto')

    const first = await cash.openSession(sellerId, 20_000)
    expect(first.ok).toBe(true)

    const second = await cash.openSession(sellerId, 30_000)
    expect(second.ok).toBe(false)
    if (!second.ok) expect(second.error.code).toBe('SESSION_ALREADY_OPEN')

    const open = await cash.getOpenSession(sellerId)
    expect(open?.openingFloatCents).toBe(20_000)
  })

  it('solo abre un turno cuando dos aperturas se ejecutan en paralelo', async () => {
    await loginSeller('Beto')

    const results = await Promise.all([
      cash.openSession(sellerId, 20_000),
      cash.openSession(sellerId, 30_000),
    ])

    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect((await storage.repositories.cashSessions.list()).filter((session) => !session.closedAt))
      .toHaveLength(1)
  })

  it('rechaza al usuario sin sesión activa', async () => {
    const result = await cash.openSession('vendedor-inexistente' as Id, 20_000)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_AUTHORIZED')
  })

  it('rechaza fondo inicial negativo', async () => {
    await loginSeller('Beto')
    const result = await cash.openSession(sellerId, -1_00)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  it('rechaza fondo inicial decimal no entero', async () => {
    await loginSeller('Beto')
    const result = await cash.openSession(sellerId, 10.5)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('CashService: gastos de caja (RF-CAJ-02)', () => {
  let sessionId: Id

  beforeEach(async () => {
    await loginSeller('Beto')
    const opened = await cash.openSession(sellerId, 20_000)
    expect(opened.ok).toBe(true)
    if (!opened.ok) return
    sessionId = opened.value.id
  })

  it('registra un gasto y lo devuelve con su identificador', async () => {
    const result = await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: 45_00,
      description: 'Descuento a cliente',
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.amountCents).toBe(45_00)
    expect(result.value.description).toBe('Descuento a cliente')
    expect(result.value.cashSessionId).toBe(sessionId)
    expect(result.value.id).toBeDefined()
  })

  it('lista los gastos de la sesión', async () => {
    await cash.addExpense({ cashSessionId: sessionId, amountCents: 10_00, description: 'Gasto 1' })
    await cash.addExpense({ cashSessionId: sessionId, amountCents: 20_00, description: 'Gasto 2' })

    const list = await cash.listExpenses(sessionId)

    expect(list).toHaveLength(2)
    expect(list.map((e) => e.description).sort()).toEqual(['Gasto 1', 'Gasto 2'])
    expect(list.reduce((sum: Cents, e) => sum + e.amountCents, 0)).toBe(30_00)
  })

  it('rechaza gasto en sesión que no existe', async () => {
    const result = await cash.addExpense({
      cashSessionId: 'sesion-inexistente' as Id,
      amountCents: 10_00,
      description: 'Gasto',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('CASH_SESSION_NOT_FOUND')
  })

  it('rechaza gasto en sesión ya cerrada', async () => {
    await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 20_00,
      explanation: 'Cuadrado',
    })

    const result = await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: 10_00,
      description: 'Gasto después del cierre',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('CASH_SESSION_CLOSED')
  })

  it('rechaza gasto con monto cero o negativo', async () => {
    const zero = await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: 0,
      description: 'Gasto cero',
    })
    expect(zero.ok).toBe(false)
    if (!zero.ok) expect(zero.error.code).toBe('VALIDATION_ERROR')

    const negative = await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: -5_00,
      description: 'Gasto negativo',
    })
    expect(negative.ok).toBe(false)
    if (!negative.ok) expect(negative.error.code).toBe('VALIDATION_ERROR')
  })

  it('rechaza gasto con descripción vacía o solo espacios', async () => {
    const empty = await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: 10_00,
      description: '',
    })
    expect(empty.ok).toBe(false)
    if (!empty.ok) expect(empty.error.code).toBe('VALIDATION_ERROR')

    const spaces = await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: 10_00,
      description: '   ',
    })
    expect(spaces.ok).toBe(false)
    if (!spaces.ok) expect(spaces.error.code).toBe('VALIDATION_ERROR')
  })

  it('rechaza gasto sin sesión de usuario activa', async () => {
    auth.logout()
    const result = await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: 10_00,
      description: 'Gasto sin auth',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_AUTHORIZED')
  })

  it('rechaza listExpenses sin sesión de usuario activa', async () => {
    auth.logout()
    const result = await cash.listExpenses(sessionId)
    expect(result).toHaveLength(0)
  })
})

describe('CashService: resumen de sesión (RF-CAJ-03, R-08)', () => {
  let sessionId: Id

  beforeEach(async () => {
    await loginSeller('Beto')
    const opened = await cash.openSession(sellerId, 20_000)
    expect(opened.ok).toBe(true)
    if (!opened.ok) return
    sessionId = opened.value.id

    await cash.addExpense({
      cashSessionId: sessionId,
      amountCents: 45_00,
      description: 'Gasto',
    })

    await storage.repositories.sales.add({
      id: 'venta-1',
      cashSessionId: sessionId,
      sellerId,
      lines: [{ productId: 'p1', lotId: 'l1', quantity: 1, unitPriceCents: 135_00, unitCostCents: 100_00 }],
      totalCents: 135_00,
      payment: { type: 'cash', receivedCents: 135_00, changeCents: 0 },
      createdAt: new Date().toISOString(),
    } as Sale)

    await storage.repositories.sales.add({
      id: 'venta-2',
      cashSessionId: sessionId,
      sellerId,
      lines: [{ productId: 'p2', lotId: 'l2', quantity: 1, unitPriceCents: 45_00, unitCostCents: 30_00 }],
      totalCents: 45_00,
      payment: { type: 'qr', receiptConfirmed: true },
      createdAt: new Date().toISOString(),
    } as Sale)

    await storage.repositories.sales.add({
      id: 'venta-credito',
      cashSessionId: sessionId,
      sellerId,
      lines: [],
      totalCents: 60_00,
      payment: { type: 'credit', customerId: 'cliente-1', dueDate: '2026-12-16' },
      createdAt: new Date().toISOString(),
    })
    await storage.repositories.customerPayments.add({
      id: 'abono-cash', customerId: 'cliente-1', amountCents: 25_00,
      method: 'cash', paidAt: (await storage.repositories.cashSessions.get(sessionId))!.openedAt, userId: sellerId,
    })
    await storage.repositories.customerPayments.add({
      id: 'abono-qr', customerId: 'cliente-1', amountCents: 30_00,
      method: 'qr', paidAt: (await storage.repositories.cashSessions.get(sessionId))!.openedAt, userId: sellerId,
    })
  })

  it('esperado = fondo + ventas efectivo - gastos; QR no suma al efectivo', async () => {
    const result = await cash.getSessionSummary(sessionId)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.cashSalesCents).toBe(135_00)
    expect(result.value.qrSalesCents).toBe(45_00)
    expect(result.value.creditSalesCents).toBe(60_00)
    expect(result.value.customerPaymentsCashCents).toBe(25_00)
    expect(result.value.totalSalesCents).toBe(240_00)
    expect(result.value.expensesCents).toBe(45_00)
    expect(result.value.expectedCashCents).toBe(20_000 + 135_00 - 45_00 + 25_00)
  })

  it('rechaza resumen de sesión inexistente', async () => {
    const result = await cash.getSessionSummary('sesion-inexistente' as Id)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('CASH_SESSION_NOT_FOUND')
  })

  it('rechaza getSessionSummary sin sesión de usuario activa', async () => {
    auth.logout()
    const result = await cash.getSessionSummary(sessionId)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_AUTHORIZED')
  })
})

describe('CashService: cierre de caja con arqueo (R-08)', () => {
  let sessionId: Id

  beforeEach(async () => {
    await loginSeller('Beto')
    const opened = await cash.openSession(sellerId, 20_000)
    expect(opened.ok).toBe(true)
    if (!opened.ok) return
    sessionId = opened.value.id
  })

  it('cierre cuadrado sin explicación', async () => {
    const result = await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 20_000,
      explanation: '',
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.closedAt).toBeDefined()
    expect(result.value.closing?.countedCents).toBe(20_000)
    expect(result.value.closing?.expectedCents).toBe(20_000)
    expect(result.value.closing?.differenceCents).toBe(0)
    expect(result.value.closing?.explanation).toBe('')
  })

  it('cierre con diferencia exige explicación obligatoria', async () => {
    const result = await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 19_000,
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('EXPLANATION_REQUIRED')
  })

  it('rechaza una explicación de solo espacios y muestra la diferencia en Bs', async () => {
    const result = await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 19_500,
      explanation: '   ',
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('EXPLANATION_REQUIRED')
      expect(result.error.why).toContain(formatCents(500))
    }
    expect((await storage.repositories.cashSessions.get(sessionId))?.closedAt).toBeUndefined()
  })

  it('cierre con diferencia y explicación se acepta', async () => {
    const result = await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 19_000,
      explanation: 'Cliente se llevó cambio extra sin cobrar',
    })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.closing?.differenceCents).toBe(-1_000)
    expect(result.value.closing?.explanation).toBe('Cliente se llevó cambio extra sin cobrar')
  })

  it('calcula el cierre junto a una venta concurrente usando el resultado confirmado', async () => {
    const category = { id: 'category-race', name: 'Bebidas', expiryAlertDays: 30 }
    const product = {
      id: 'product-race',
      name: 'Bebida',
      categoryId: category.id,
      priceCents: 1500,
      costCents: 800,
      minStock: 0,
      isFavorite: false,
      active: true,
    }
    await storage.repositories.categories.put(category)
    await storage.repositories.products.put(product)
    await storage.repositories.lots.put({
      id: 'lot-race',
      productId: product.id,
      expiryDate: '2026-12-10',
      unitCostCents: 800,
      receivedAt: '2026-12-01T14:00:00.000Z',
    })
    await storage.repositories.stockMovements.add({
      id: 'receipt-race',
      type: 'receipt',
      productId: product.id,
      lotId: 'lot-race',
      quantity: 1,
      occurredAt: '2026-12-01T14:00:00.000Z',
      userId: sellerId,
    })

    let nextId = 0
    const newId = () => `race-${++nextId}`
    const inventory = new LotInventoryServiceImpl(storage, auth, { newId })
    const sales = new SalesServiceImpl(storage, inventory, cash, auth, { newId })
    const originalTransaction = storage.transaction.bind(storage)
    let notifyCloseTransaction!: () => void
    let releaseCloseTransaction!: () => void
    let delayFirstTransaction = true
    const closeTransactionStarted = new Promise<void>((resolve) => {
      notifyCloseTransaction = resolve
    })
    const closeTransactionGate = new Promise<void>((resolve) => {
      releaseCloseTransaction = resolve
    })
    storage.transaction = async <T>(work: (repositories: Repositories) => Promise<T>) => {
      if (delayFirstTransaction) {
        delayFirstTransaction = false
        notifyCloseTransaction()
        await closeTransactionGate
      }
      return originalTransaction(work)
    }

    const closePromise = cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 21_500,
      explanation: '',
    })
    await closeTransactionStarted
    const sale = await sales.registerSale({
      id: 'sale-race-close',
      sellerId,
      lines: [{ productId: product.id, quantity: 1 }],
      payment: { type: 'cash', receivedCents: 2000 },
    }, '2026-12-01')
    releaseCloseTransaction()
    const closed = await closePromise

    expect(sale.ok).toBe(true)
    expect(closed.ok).toBe(true)
    if (!closed.ok) return
    expect(closed.value.closing?.expectedCents).toBe(21_500)
    expect(closed.value.closing?.differenceCents).toBe(0)
    expect(closed.value.closing?.explanation).toBe('')
  })

  it('rechaza cierre de sesión ya cerrada', async () => {
    await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 20_000,
      explanation: 'Cuadrado',
    })

    const result = await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 20_000,
      explanation: 'Otro intento',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('CASH_SESSION_CLOSED')
  })

  it('rechaza cierre con contado negativo', async () => {
    const result = await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: -5_00,
      explanation: 'Negativo',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('VALIDATION_ERROR')
  })

  it('rechaza cierre sin sesión de usuario activa', async () => {
    auth.logout()
    const result = await cash.closeSession({
      cashSessionId: sessionId,
      countedCents: 20_000,
      explanation: 'Sin auth',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('NOT_AUTHORIZED')
  })
})
