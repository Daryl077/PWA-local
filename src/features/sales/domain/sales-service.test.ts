import { describe, expect, expectTypeOf, it } from 'vitest'

import type { CashSession, Product, Sale, StockMovement, UserInfo } from '../../../contracts/entities'
import type { AuthService, SalesService } from '../../../contracts/services'
import { CashServiceImpl } from '../../cash'
import { InventoryServiceImpl } from '../../inventory'
import { SalesServiceImpl, type SalesServiceCash } from './sales-service'
import { MemoryStorage } from '../testing/memory-storage'
import { createTestSqliteStorage } from '../../../storage/sqlite/testing'
import type { SqliteStorage } from '../../../storage/sqlite/sqlite-storage'

const TODAY = '2026-12-01'
const NOW = '2026-12-01T15:00:00.000Z'
const SELLER = 'seller-1'

const OPEN_SESSION: CashSession = {
  id: 'session-1',
  sellerId: SELLER,
  openedAt: NOW,
  openingFloatCents: 0,
}

const CATEGORY = { id: 'cat-cervezas', name: 'Cervezas', expiryAlertDays: 30 }

const PRODUCT: Product = {
  id: 'prod-cerveza',
  name: 'Cerveza 620 ml',
  categoryId: CATEGORY.id,
  priceCents: 1500,
  costCents: 800,
  minStock: 5,
  isFavorite: true,
  active: true,
}

function createPermissiveAuth(
  user: UserInfo | null = {
    id: SELLER,
    name: 'Vendedor',
    role: 'seller',
    active: true,
  },
  allowed = true,
): AuthService {
  const loginUser = user ?? {
    id: SELLER,
    name: 'Vendedor',
    role: 'seller' as const,
    active: true,
  }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: loginUser }),
    logout: () => {},
    lock: () => {},
    can: () => allowed,
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

function createCashFake(session: CashSession | null): SalesServiceCash {
  return {
    getOpenSession: async (sellerId) => (session?.sellerId === sellerId ? session : null),
  }
}

type TestContext = {
  storage: MemoryStorage
  inventory: InventoryServiceImpl
  sales: SalesService
}

async function createContext(
  options: { openSession?: CashSession | null; auth?: AuthService } = {},
): Promise<TestContext> {
  const storage = new MemoryStorage()
  await storage.categories.put(CATEGORY)
  await storage.products.put(PRODUCT)

  let sequence = 0
  const newId = () => `id-${++sequence}`
  const inventory = new InventoryServiceImpl(storage, createPermissiveAuth(), {
    now: () => NOW,
    newId,
  })
  const cash = createCashFake(
    options.openSession === undefined ? OPEN_SESSION : options.openSession,
  )
  const sales = new SalesServiceImpl(storage, inventory, cash, options.auth ?? createPermissiveAuth(), {
    now: () => NOW,
    newId,
  })

  return { storage, inventory, sales }
}

async function receiveLot(
  inventory: InventoryServiceImpl,
  quantity: number,
  expiryDate: string,
  unitCostCents: number,
): Promise<string> {
  return receiveProductLot(inventory, PRODUCT.id, quantity, expiryDate, unitCostCents)
}

async function receiveProductLot(
  inventory: InventoryServiceImpl,
  productId: string,
  quantity: number,
  expiryDate: string,
  unitCostCents: number,
): Promise<string> {
  const result = await inventory.receiveLot({
    productId,
    quantity,
    expiryDate,
    unitCostCents,
    userId: SELLER,
    acceptExpired: true,
  })
  if (!result.ok) throw new Error(result.error.why)

  return result.value.id
}

function saleMovements(storage: MemoryStorage): Array<Extract<StockMovement, { type: 'sale' }>> {
  return storage.stockMovements.items.filter(
    (movement): movement is Extract<StockMovement, { type: 'sale' }> => movement.type === 'sale',
  )
}

describe('SalesServiceImpl: contrato', () => {
  it('implementa toda la interfaz SalesService sin cambiarla', async () => {
    const { sales } = await createContext()

    expectTypeOf(sales).toMatchTypeOf<SalesService>()
  })

  it('usa la caja abierta del vendedor al registrar la venta (RF-POS-01)', async () => {
    const { inventory, sales } = await createContext()
    await receiveLot(inventory, 5, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-1',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 2 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.cashSessionId).toBe(OPEN_SESSION.id)
  })
})

describe('registerSale: PEPS y vencimientos', () => {
  it('vende una caja x12 descontando 8 y 4 unidades de dos lotes (RF-INV-08, R-12)', async () => {
    const { storage, inventory, sales } = await createContext()
    const lotA = await receiveLot(inventory, 8, '2026-12-10', 1000)
    const lotB = await receiveLot(inventory, 20, '2026-12-20', 1000)
    await storage.repositories.presentations.put({
      id: 'presentation-case-12', productId: PRODUCT.id, name: 'Caja x12',
      unitsPerPresentation: 12, priceCents: 15_000, active: true,
    })

    const result = await sales.registerSale({
      id: 'sale-case-12', sellerId: SELLER,
      lines: [{ type: 'presentation', presentationId: 'presentation-case-12', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 15_000 },
    }, TODAY)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.totalCents).toBe(15_000)
    expect(result.value.lines).toMatchObject([{
      type: 'presentation', presentationId: 'presentation-case-12', productId: PRODUCT.id,
      quantity: 1, unitsPerPresentation: 12, unitPriceCents: 15_000,
    }])
    expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(16)
    expect(saleMovements(storage).map(({ lotId, quantity }) => ({ lotId, quantity }))).toEqual([
      { lotId: lotA, quantity: 8 }, { lotId: lotB, quantity: 4 },
    ])
  })

  it('vende dos cajas descontando 24 unidades por PEPS (RF-INV-08, R-12)', async () => {
    const { storage, inventory, sales } = await createContext()
    const lotA = await receiveLot(inventory, 8, '2026-12-10', 1000)
    const lotB = await receiveLot(inventory, 20, '2026-12-20', 1000)
    await storage.repositories.presentations.put({
      id: 'presentation-case-12', productId: PRODUCT.id, name: 'Caja x12',
      unitsPerPresentation: 12, priceCents: 15_000, active: true,
    })

    const result = await sales.registerSale({
      id: 'sale-two-cases', sellerId: SELLER,
      lines: [{ type: 'presentation', presentationId: 'presentation-case-12', quantity: 2 }],
      payment: { type: 'cash', receivedCents: 30_000 },
    }, TODAY)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.totalCents).toBe(30_000)
    expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(4)
    expect(saleMovements(storage).map(({ lotId, quantity }) => ({ lotId, quantity }))).toEqual([
      { lotId: lotA, quantity: 8 }, { lotId: lotB, quantity: 16 },
    ])
  })

  it('rechaza una caja sin stock suficiente e indica las unidades faltantes (RF-INV-08, R-12)', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 8, '2026-12-10', 1000)
    await storage.repositories.presentations.put({
      id: 'presentation-case-12', productId: PRODUCT.id, name: 'Caja x12',
      unitsPerPresentation: 12, priceCents: 15_000, active: true,
    })

    const result = await sales.registerSale({
      id: 'sale-short-case', sellerId: SELLER,
      lines: [{ type: 'presentation', presentationId: 'presentation-case-12', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 15_000 },
    }, TODAY)

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('INSUFFICIENT_STOCK')
    expect(`${result.error.what} ${result.error.why} ${result.error.how}`).toContain('Faltan 4 unidades')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })

  it('no vende presentaciones desactivadas y conserva la línea de una venta anterior (RF-INV-08)', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 24, '2026-12-10', 1000)
    await storage.repositories.presentations.put({
      id: 'presentation-case-12', productId: PRODUCT.id, name: 'Caja x12',
      unitsPerPresentation: 12, priceCents: 15_000, active: true,
    })
    const priorSale = await sales.registerSale({
      id: 'sale-before-deactivation', sellerId: SELLER,
      lines: [{ type: 'presentation', presentationId: 'presentation-case-12', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 15_000 },
    }, TODAY)
    expect(priorSale.ok).toBe(true)

    await storage.repositories.presentations.put({
      id: 'presentation-case-12', productId: PRODUCT.id, name: 'Caja x12',
      unitsPerPresentation: 12, priceCents: 15_000, active: false,
    })
    const blockedSale = await sales.registerSale({
      id: 'sale-after-deactivation', sellerId: SELLER,
      lines: [{ type: 'presentation', presentationId: 'presentation-case-12', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 15_000 },
    }, TODAY)

    expect(blockedSale).toMatchObject({ ok: false, error: { code: 'PRESENTATION_UNAVAILABLE' } })
    expect(storage.sales.items[0]?.lines).toMatchObject([{
      type: 'presentation', presentationId: 'presentation-case-12', unitPriceCents: 15_000,
    }])
    expect(storage.sales.items).toHaveLength(1)
  })

  it('vende 3 unidades tomando primero el lote B que vence antes (R-01)', async () => {
    const { storage, inventory, sales } = await createContext()
    const lotA = await receiveLot(inventory, 5, '2026-12-10', 800)
    const lotB = await receiveLot(inventory, 2, '2026-12-05', 700)

    const result = await sales.registerSale(
      {
        id: 'sale-peps',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 3 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.value.lines).toEqual([
      {
        type: 'product',
        productId: PRODUCT.id,
        lotId: lotB,
        quantity: 2,
        unitPriceCents: 1500,
        unitCostCents: 700,
        stockMovementIds: expect.any(Array),
      },
      {
        type: 'product',
        productId: PRODUCT.id,
        lotId: lotA,
        quantity: 1,
        unitPriceCents: 1500,
        unitCostCents: 800,
        stockMovementIds: expect.any(Array),
      },
    ])
    expect(result.value.totalCents).toBe(4500)
    expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(4)

    const movements = saleMovements(storage)
    expect(movements).toHaveLength(2)
    expect(movements.map((movement) => movement.quantity).sort()).toEqual([1, 2])
    expect(movements.every((movement) => movement.saleId === 'sale-peps')).toBe(true)
    expect(movements.map((movement) => movement.id).sort()).toEqual(
      result.value.lines.flatMap((line) => line.stockMovementIds).sort(),
    )
  })

  it('salta un lote vencido aunque todavía tenga stock (R-02)', async () => {
    const { inventory, sales } = await createContext()
    const lotA = await receiveLot(inventory, 5, '2026-12-10', 800)
    await receiveLot(inventory, 2, '2026-12-05', 700)

    const result = await sales.registerSale(
      {
        id: 'sale-skip-expired',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 3 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      '2026-12-06',
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.lines).toEqual([
      {
        type: 'product',
        productId: PRODUCT.id,
        lotId: lotA,
        quantity: 3,
        unitPriceCents: 1500,
        unitCostCents: 800,
        stockMovementIds: expect.any(Array),
      },
    ])
  })

  it('rechaza la venta completa si todo el stock está vencido (R-02, R-04)', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 2, '2026-12-05', 700)

    const result = await sales.registerSale(
      {
        id: 'sale-expired',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 1 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      '2026-12-06',
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('INSUFFICIENT_STOCK')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })

  it('rechaza la venta completa si falta stock de un producto (R-04)', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 2, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-insufficient',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 3 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('INSUFFICIENT_STOCK')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })
})

describe('registerSale: combos (RF-POS-07, R-13)', () => {
  const ron = { ...PRODUCT, id: 'prod-ron', name: 'Ron', priceCents: 8000, costCents: 6000 }
  const cola = { ...PRODUCT, id: 'prod-cola', name: 'Coca-Cola 2 L', priceCents: 1500, costCents: 1100 }
  const ice = { ...PRODUCT, id: 'prod-ice', name: 'Hielo', priceCents: 500, costCents: 250 }
  const combo = {
    id: 'combo-fiesta', name: 'Combo fiesta', priceCents: 9000, active: true,
    components: [
      { productId: ron.id, quantity: 1 },
      { productId: cola.id, quantity: 1 },
      { productId: ice.id, quantity: 1 },
    ],
  }

  async function seedComboContext() {
    const context = await createContext()
    for (const product of [ron, cola, ice]) await context.storage.products.put(product)
    await context.storage.combos.put(combo)
    await receiveProductLot(context.inventory, ron.id, 1, '2026-12-10', 6000)
    await receiveProductLot(context.inventory, cola.id, 1, '2026-12-10', 1100)
    await receiveProductLot(context.inventory, ice.id, 1, '2026-12-10', 250)
    return context
  }

  it('vende el combo a Bs 90 y descuenta un lote de cada componente por PEPS', async () => {
    const { storage, sales } = await seedComboContext()
    await expect(new InventoryServiceImpl(storage, createPermissiveAuth()).getComboAvailability(combo.id, TODAY)).resolves.toMatchObject({
      ok: true, value: { availableQuantity: 1 },
    })
    const result = await sales.registerSale({
      id: 'sale-combo', sellerId: SELLER,
      lines: [{ type: 'combo', comboId: combo.id, quantity: 1 }],
      payment: { type: 'cash', receivedCents: 9000 },
    }, TODAY)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.totalCents).toBe(9000)
    expect(result.value.lines).toMatchObject([{
      type: 'combo', comboId: combo.id, unitPriceCents: 9000,
      components: [
        { productId: ron.id, quantity: 1, normalUnitPriceCents: 8000 },
        { productId: cola.id, quantity: 1, normalUnitPriceCents: 1500 },
        { productId: ice.id, quantity: 1, normalUnitPriceCents: 500 },
      ],
    }])
    expect(saleMovements(storage).map(({ productId, quantity }) => ({ productId, quantity }))).toEqual([
      { productId: ron.id, quantity: 1 }, { productId: cola.id, quantity: 1 }, { productId: ice.id, quantity: 1 },
    ])
  })

  it('vende dos unidades del mismo producto cuando el componente lo requiere', async () => {
    const { storage, inventory, sales } = await createContext()
    await storage.combos.put({
      id: 'combo-two-beers', name: 'Dos cervezas', priceCents: 2500, active: true,
      components: [{ productId: PRODUCT.id, quantity: 2 }],
    })
    await receiveLot(inventory, 4, '2026-12-10', 800)
    await expect(inventory.getComboAvailability('combo-two-beers', TODAY)).resolves.toMatchObject({
      ok: true, value: { availableQuantity: 2 },
    })

    const result = await sales.registerSale({
      id: 'sale-two-beers', sellerId: SELLER,
      lines: [{ type: 'combo', comboId: 'combo-two-beers', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 2500 },
    }, TODAY)

    expect(result.ok).toBe(true)
    expect(saleMovements(storage).map((movement) => movement.quantity)).toEqual([2])
    await expect(inventory.getStock(PRODUCT.id, TODAY)).resolves.toBe(2)
  })

  it('reparte un componente entre sus lotes PEPS y registra un movimiento por lote', async () => {
    const { storage, inventory, sales } = await createContext()
    const firstLot = await receiveLot(inventory, 2, '2026-12-05', 800)
    const secondLot = await receiveLot(inventory, 3, '2026-12-10', 900)
    await storage.combos.put({
      id: 'combo-three-beers', name: 'Tres cervezas', priceCents: 4000, active: true,
      components: [{ productId: PRODUCT.id, quantity: 3 }],
    })

    const result = await sales.registerSale({
      id: 'sale-three-beers', sellerId: SELLER,
      lines: [{ type: 'combo', comboId: 'combo-three-beers', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 4000 },
    }, TODAY)

    expect(result.ok).toBe(true)
    expect(saleMovements(storage).map(({ lotId, quantity }) => ({ lotId, quantity }))).toEqual([
      { lotId: firstLot, quantity: 2 }, { lotId: secondLot, quantity: 1 },
    ])
  })

  it('rechaza sin stock e indica el producto faltante y las unidades', async () => {
    const { storage, inventory, sales } = await createContext()
    await storage.products.put(ron)
    await storage.products.put(cola)
    await storage.combos.put({
      id: 'combo-short', name: 'Ron con cola', priceCents: 8500, active: true,
      components: [{ productId: ron.id, quantity: 1 }, { productId: cola.id, quantity: 2 }],
    })
    await receiveProductLot(inventory, ron.id, 1, '2026-12-10', 6000)
    await receiveProductLot(inventory, cola.id, 1, '2026-12-10', 1100)

    const result = await sales.registerSale({
      id: 'sale-short-combo', sellerId: SELLER,
      lines: [{ type: 'combo', comboId: 'combo-short', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 8500 },
    }, TODAY)

    expect(result).toMatchObject({ ok: false, error: { code: 'INSUFFICIENT_STOCK' } })
    if (result.ok) return
    expect(`${result.error.what} ${result.error.why} ${result.error.how}`).toContain('Coca-Cola 2 L')
    expect(`${result.error.what} ${result.error.why} ${result.error.how}`).toContain('Falta 1 unidad')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })

  it('rechaza un combo si uno de sus productos está inactivo', async () => {
    const { storage, inventory, sales } = await createContext()
    await storage.products.put(ron)
    await storage.products.put({ ...cola, active: false })
    await storage.combos.put({
      id: 'combo-inactive-component', name: 'Ron con cola', priceCents: 8500, active: true,
      components: [{ productId: ron.id, quantity: 1 }, { productId: cola.id, quantity: 1 }],
    })
    await receiveProductLot(inventory, ron.id, 1, '2026-12-10', 6000)

    const result = await sales.registerSale({
      id: 'sale-inactive-component', sellerId: SELLER,
      lines: [{ type: 'combo', comboId: 'combo-inactive-component', quantity: 1 }],
      payment: { type: 'cash', receivedCents: 8500 },
    }, TODAY)

    expect(result).toMatchObject({ ok: false, error: { code: 'COMBO_COMPONENT_INACTIVE' } })
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })
})

describe('registerSale: permisos y datos', () => {
  it('rechaza que un vendedor registre la venta a nombre de otro', async () => {
    const user = { id: 'seller-a', name: 'Vendedor A', role: 'seller' as const, active: true }
    const { storage, inventory, sales } = await createContext({
      auth: createPermissiveAuth(user),
    })
    await receiveLot(inventory, 1, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-spoofed-seller',
        sellerId: 'seller-b',
        lines: [{ productId: PRODUCT.id, quantity: 1 }],
        payment: { type: 'cash', receivedCents: 2000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('NOT_AUTHORIZED')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })

  it('rechaza ventas cuando la sesión está bloqueada', async () => {
    const { storage, sales } = await createContext({
      auth: createPermissiveAuth(null, false),
    })

    const result = await sales.registerSale(
      {
        id: 'sale-locked-session',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 1 }],
        payment: { type: 'cash', receivedCents: 2000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('NOT_AUTHORIZED')
    expect(storage.sales.items).toHaveLength(0)
  })

  it('rechaza productos inactivos', async () => {
    const { storage, inventory, sales } = await createContext()
    await storage.products.put({ ...PRODUCT, active: false })
    await receiveLot(inventory, 1, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-inactive-product',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 1 }],
        payment: { type: 'cash', receivedCents: 2000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('PRODUCT_INACTIVE')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })

  it('fusiona líneas duplicadas antes de comprobar el stock', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 1, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-duplicate-lines',
        sellerId: SELLER,
        lines: [
          { productId: PRODUCT.id, quantity: 1 },
          { productId: PRODUCT.id, quantity: 1 },
        ],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('INSUFFICIENT_STOCK')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })

  it('limita cada línea de venta a 10.000 unidades', async () => {
    const { storage, sales } = await createContext()

    const result = await sales.registerSale(
      {
        id: 'sale-line-limit',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 10_001 }],
        payment: { type: 'cash', receivedCents: 1_000_000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('INVALID_SALE')
    expect(storage.sales.items).toHaveLength(0)
  })
})

describe('registerSale: caja obligatoria', () => {
  it('no vende si el vendedor no tiene una caja abierta', async () => {
    const { storage, inventory, sales } = await createContext({ openSession: null })
    await receiveLot(inventory, 5, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-no-cash',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 1 }],
        payment: { type: 'cash', receivedCents: 2000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('NO_OPEN_CASH_SESSION')
    expect(result.error.how).toContain('Abre tu caja')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })
})

describe('registerSale: cobro y vuelto', () => {
  it('calcula el vuelto en efectivo (RF-POS-03, R-05)', async () => {
    const { inventory, sales } = await createContext()
    await receiveLot(inventory, 5, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-cash',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 3 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.totalCents).toBe(4500)
    expect(result.value.payment).toEqual({
      type: 'cash',
      receivedCents: 5000,
      changeCents: 500,
    })
  })

  it('explica cuánto falta cuando el efectivo no alcanza (R-05)', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 5, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-short-cash',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 3 }],
        payment: { type: 'cash', receivedCents: 4000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('INSUFFICIENT_PAYMENT')
    expect(result.error.why).toBe('Falta Bs 5,00 para completar el cobro.')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
  })

  it('registra el QR con confirmación manual del comprobante (RF-POS-04)', async () => {
    const { inventory, sales } = await createContext()
    await receiveLot(inventory, 5, '2026-12-10', 800)

    const result = await sales.registerSale(
      {
        id: 'sale-qr',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 1 }],
        payment: { type: 'qr', receiptConfirmed: true },
      },
      TODAY,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.payment).toEqual({ type: 'qr', receiptConfirmed: true })
  })
})

describe('registerSale: idempotencia y transacción', () => {
  it('no duplica una venta con el mismo id y devuelve la existente', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 5, '2026-12-10', 800)
    const input = {
      id: 'sale-idempotent',
      sellerId: SELLER,
      lines: [{ productId: PRODUCT.id, quantity: 2 }],
      payment: { type: 'cash' as const, receivedCents: 5000 },
    }

    const first = await sales.registerSale(input, TODAY)
    const second = await sales.registerSale(input, TODAY)

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    if (!first.ok || !second.ok) return
    expect(second.value).toEqual(first.value)
    expect(storage.sales.items).toHaveLength(1)
    expect(saleMovements(storage)).toHaveLength(1)
    expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(3)
  })

  it('revierte los movimientos si falla el guardado de la venta', async () => {
    const { storage, inventory, sales } = await createContext()
    await receiveLot(inventory, 5, '2026-12-10', 800)
    storage.sales.failOnAdd = true

    const result = await sales.registerSale(
      {
        id: 'sale-rollback',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 2 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      TODAY,
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('STORAGE_ERROR')
    expect(storage.sales.items).toHaveLength(0)
    expect(saleMovements(storage)).toHaveLength(0)
    expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(5)
  })


})

describe('registerSale: transacción concurrente en SQLite (RNF-PLA-04)', () => {
  async function createSqliteContext(quantity: number) {
    const storage: SqliteStorage = await createTestSqliteStorage()
    await storage.repositories.users.put({
      id: SELLER, name: 'Vendedor', role: 'seller', active: true, passwordHash: 'hash',
    })
    await storage.repositories.categories.put(CATEGORY)
    await storage.repositories.products.put(PRODUCT)
    await storage.repositories.lots.put({
      id: 'lot-concurrent',
      productId: PRODUCT.id,
      expiryDate: '2026-12-10',
      unitCostCents: 800,
      receivedAt: NOW,
    })
    await storage.repositories.stockMovements.add({
      id: 'receipt-concurrent',
      type: 'receipt',
      productId: PRODUCT.id,
      lotId: 'lot-concurrent',
      quantity,
      occurredAt: NOW,
      userId: SELLER,
    })
    await storage.repositories.cashSessions.put(OPEN_SESSION)

    let sequence = 0
    const newId = () => `atomic-${++sequence}`
    const inventory = new InventoryServiceImpl(storage, createPermissiveAuth(), { now: () => NOW, newId })
    const cash = new CashServiceImpl(storage, createPermissiveAuth())
    const sales = new SalesServiceImpl(storage, inventory, cash, createPermissiveAuth(), {
      now: () => NOW,
      newId,
    })
    return { storage, inventory, sales }
  }

  it('solo acepta una de dos ventas concurrentes que compiten por la última unidad', async () => {
    const { storage, inventory, sales } = await createSqliteContext(1)
    const input = (id: string) => ({
      id,
      sellerId: SELLER,
      lines: [{ productId: PRODUCT.id, quantity: 1 }],
      payment: { type: 'cash' as const, receivedCents: 2000 },
    })

    try {
      const results = await Promise.all([
        sales.registerSale(input('sale-race-1'), TODAY),
        sales.registerSale(input('sale-race-2'), TODAY),
      ])

      expect(results.filter((result) => result.ok)).toHaveLength(1)
      expect(await storage.repositories.sales.list()).toHaveLength(1)
      expect((await storage.repositories.stockMovements.list()).filter((movement) => movement.type === 'sale'))
        .toHaveLength(1)
      expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(0)
    } finally {
      await storage.close()
    }
  })

  it('serializa dos solicitudes concurrentes con el mismo id como una sola venta', async () => {
    const { storage, inventory, sales } = await createSqliteContext(5)
    const input = {
      id: 'sale-same-id-race',
      sellerId: SELLER,
      lines: [{ productId: PRODUCT.id, quantity: 2 }],
      payment: { type: 'cash' as const, receivedCents: 5000 },
    }

    try {
      const results = await Promise.all([
        sales.registerSale(input, TODAY),
        sales.registerSale(input, TODAY),
      ])

      expect(results.every((result) => result.ok)).toBe(true)
      expect(results[0]).toEqual(results[1])
      expect(await storage.repositories.sales.list()).toHaveLength(1)
      expect((await storage.repositories.stockMovements.list()).filter((movement) => movement.type === 'sale'))
        .toHaveLength(1)
      expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(3)
    } finally {
      await storage.close()
    }
  })

  it('no persiste la venta si falla el guardado de un movimiento de stock', async () => {
    const { storage, inventory, sales } = await createSqliteContext(5)
    const originalTransaction = storage.transaction.bind(storage)
    storage.transaction = async (work) => originalTransaction(async (repositories) => {
      const originalAdd = repositories.stockMovements.add.bind(repositories.stockMovements)
      repositories.stockMovements.add = async (movement) => {
        if (movement.type === 'sale') throw new Error('Fallo simulado al guardar movimiento')
        await originalAdd(movement)
      }
      return work(repositories)
    })

    try {
      const result = await sales.registerSale({
        id: 'sale-movement-failure',
        sellerId: SELLER,
        lines: [{ productId: PRODUCT.id, quantity: 2 }],
        payment: { type: 'cash', receivedCents: 5000 },
      }, TODAY)

      expect(result.ok).toBe(false)
      expect(await storage.repositories.sales.list()).toHaveLength(0)
      expect((await storage.repositories.stockMovements.list()).filter((movement) => movement.type === 'sale'))
        .toHaveLength(0)
      expect(await inventory.getStock(PRODUCT.id, TODAY)).toBe(5)
    } finally {
      await storage.close()
    }
  })
})

describe('listSales', () => {
  const baseSale: Sale = {
    id: 'sale-1',
    cashSessionId: 'session-a',
    sellerId: SELLER,
    lines: [],
    totalCents: 0,
    payment: { type: 'qr', receiptConfirmed: true },
    createdAt: '2026-12-01T10:00:00.000Z',
  }

  async function seedSales(): Promise<{ storage: MemoryStorage; sales: SalesService }> {
    const context = await createContext()
    await context.storage.sales.add(baseSale)
    await context.storage.sales.add({
      ...baseSale,
      id: 'sale-2',
      cashSessionId: 'session-b',
      createdAt: '2026-12-01T12:00:00.000Z',
    })
    await context.storage.sales.add({
      ...baseSale,
      id: 'sale-3',
      cashSessionId: 'session-a',
      createdAt: '2026-12-01T14:00:00.000Z',
    })
    return context
  }

  it('filtra por turno de caja', async () => {
    const { sales } = await seedSales()

    expect((await sales.listSales({ cashSessionId: 'session-a' })).map((sale) => sale.id)).toEqual([
      'sale-1',
      'sale-3',
    ])
  })

  it('filtra por rango de fechas', async () => {
    const { sales } = await seedSales()

    expect(
      (await sales.listSales({ from: '2026-12-01T11:00:00.000Z' })).map((sale) => sale.id),
    ).toEqual(['sale-2', 'sale-3'])
    expect(
      (await sales.listSales({ to: '2026-12-01T13:00:00.000Z' })).map((sale) => sale.id),
    ).toEqual(['sale-1', 'sale-2'])
  })

  it('combina los filtros y devuelve todas las ventas sin filtros', async () => {
    const { sales } = await seedSales()

    expect(
      (
        await sales.listSales({
          cashSessionId: 'session-a',
          from: '2026-12-01T11:00:00.000Z',
        })
      ).map((sale) => sale.id),
    ).toEqual(['sale-3'])
    expect(await sales.listSales()).toHaveLength(3)
  })
})
