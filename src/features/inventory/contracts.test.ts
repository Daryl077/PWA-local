import { describe, expect, expectTypeOf, it } from 'vitest'

import { can } from '../auth'
import type { Cents, Id, IsoDate, Result } from '../../contracts/common'
import type {
  Category,
  Lot,
  Product,
  ProductImage,
  Role,
  StockMovement,
  WasteReason,
} from '../../contracts/entities'
import type {
  Action,
  ExpiringLot,
  InventoryService,
  LotAllocation,
  LotView,
  ProductView,
} from '../../contracts/services'
import fakeSource from './fake.ts?raw'
import { createInventoryFake } from './fake'

describe('contrato de InventoryService', () => {
  it('expone solo los métodos acordados', () => {
    expectTypeOf<keyof InventoryService>().toEqualTypeOf<
      | 'getStock'
      | 'allocateForSale'
      | 'listExpiringLots'
      | 'registerWaste'
      | 'receiveLot'
      | 'editLot'
      | 'getLotPresentationComboSoldUnits'
      | 'adjustStock'
      | 'listCategories'
      | 'createCategory'
      | 'updateCategory'
      | 'deleteCategory'
      | 'listProducts'
      | 'listPresentations'
      | 'createPresentation'
      | 'updatePresentation'
      | 'listCombos'
      | 'createCombo'
      | 'updateCombo'
      | 'deleteCombo'
      | 'getComboAvailability'
      | 'getProductImage'
      | 'saveProductImage'
      | 'removeProductImage'
      | 'listLots'
      | 'listMovements'
      | 'createProduct'
      | 'updateProduct'
      | 'deleteProduct'
    >()
  })

  it('getStock devuelve el stock total del producto (RF-INV-01)', () => {
    expectTypeOf<InventoryService['getStock']>().toEqualTypeOf<
      (productId: Id, today: IsoDate) => Promise<number>
    >()
  })

  it('permite leer imágenes y limita guardar o quitar al caso de uso de inventario (RF-INV-09)', () => {
    expectTypeOf<InventoryService['getProductImage']>().toEqualTypeOf<
      (productId: Id) => Promise<ProductImage | null>
    >()
    expectTypeOf<InventoryService['saveProductImage']>().toEqualTypeOf<
      (input: { productId: Id; dataBase64: string }) => Promise<Result<ProductImage>>
    >()
    expectTypeOf<InventoryService['removeProductImage']>().toEqualTypeOf<
      (productId: Id) => Promise<Result<void>>
    >()
  })

  it('allocateForSale devuelve las asignaciones de lotes (RF-INV-06)', () => {
    expectTypeOf<InventoryService['allocateForSale']>().toEqualTypeOf<
      (productId: Id, quantity: number, today: IsoDate) => Promise<Result<LotAllocation[]>>
    >()
  })

  it('oculta el costo del lote al Vendedor en las alertas (RF-SEG-02)', () => {
    expectTypeOf<InventoryService['listExpiringLots']>().toEqualTypeOf<
      (today: IsoDate, viewerRole: Role) => Promise<ExpiringLot[]>
    >()

    expectTypeOf<keyof ExpiringLot>().toEqualTypeOf<
      'lotId' | 'productId' | 'productName' | 'expiryDate' | 'daysLeft' | 'unitCostCents'
    >()
    expectTypeOf<ExpiringLot['unitCostCents']>().toEqualTypeOf<Cents | null>()
  })

  it('receiveLot permite confirmar un lote vencido (RF-INV-02)', () => {
    expectTypeOf<InventoryService['receiveLot']>().toEqualTypeOf<
      (input: {
        productId: Id
        quantity: number
        expiryDate: IsoDate
        unitCostCents: Cents
        userId: Id
        acceptExpired?: boolean
      }) => Promise<Result<Lot>>
    >()
  })

  it('registerWaste calcula lossCents y no lo recibe (RF-INV-05)', () => {
    expectTypeOf<InventoryService['registerWaste']>().toEqualTypeOf<
      (input: {
        lotId: Id
        quantity: number
        reason: WasteReason
        userId: Id
      }) => Promise<Result<StockMovement>>
    >()
  })

  it('adjustStock registra el ajuste con su motivo y usuario (RF-INV-05)', () => {
    expectTypeOf<InventoryService['adjustStock']>().toEqualTypeOf<
      (input: {
        lotId: Id
        delta: number
        reason: string
        userId: Id
      }) => Promise<Result<StockMovement>>
    >()
  })

  it('expone el CRUD de categorías en InventoryService (RF-INV-01)', () => {
    expectTypeOf<InventoryService['listCategories']>().toEqualTypeOf<() => Promise<Category[]>>()
    expectTypeOf<InventoryService['createCategory']>().toEqualTypeOf<
      (input: { name: string; expiryAlertDays: number }) => Promise<Result<Category>>
    >()
    expectTypeOf<InventoryService['updateCategory']>().toEqualTypeOf<
      (input: { id: Id; name?: string; expiryAlertDays?: number }) => Promise<Result<Category>>
    >()
    expectTypeOf<InventoryService['deleteCategory']>().toEqualTypeOf<
      (id: Id) => Promise<Result<void>>
    >()
  })

  it('expone el CRUD de productos en InventoryService (RF-INV-02)', () => {
    expectTypeOf<InventoryService['listProducts']>().toEqualTypeOf<() => Promise<ProductView[]>>()
    expectTypeOf<InventoryService['listLots']>().toEqualTypeOf<
      (productId?: Id) => Promise<LotView[]>
    >()
    expectTypeOf<InventoryService['createProduct']>().toEqualTypeOf<
      (input: {
        name: string
        categoryId: Id
        priceCents: Cents
        costCents: Cents
        minStock: number
        isFavorite: boolean
        active: boolean
      }) => Promise<Result<Product>>
    >()
    expectTypeOf<InventoryService['updateProduct']>().toEqualTypeOf<
      (input: {
        id: Id
        name?: string
        categoryId?: Id
        priceCents?: Cents
        costCents?: Cents
        minStock?: number
        isFavorite?: boolean
        active?: boolean
      }) => Promise<Result<Product>>
    >()
    expectTypeOf<InventoryService['deleteProduct']>().toEqualTypeOf<
      (id: Id) => Promise<Result<void>>
    >()
  })
})

describe('permiso register_waste', () => {
  it('solo el Dueño puede registrar mermas (RF-SEG-02)', () => {
    expect(can('owner', 'register_waste')).toBe(true)
    expect(can('seller', 'register_waste')).toBe(false)
  })

  it('la acción se llama register_waste, no registerwaste', () => {
    expectTypeOf<'register_waste'>().toMatchTypeOf<Action>()

    // @ts-expect-error La acción del contrato es register_waste.
    expectTypeOf<'registerwaste'>().toMatchTypeOf<Action>()
  })
})

describe('fake en memoria de InventoryService', () => {
  it('implementa el contrato sin depender del almacenamiento local', async () => {
    let nextId = 0
    const fake: InventoryService = createInventoryFake({
      now: () => '2026-11-20T12:00:00.000Z',
      newId: () => `fake-id-${++nextId}`,
    })

    // Stock de producto inexistente es 0
    await expect(fake.getStock('producto-inexistente', '2026-11-07')).resolves.toBe(0)
    await expect(fake.listExpiringLots('2026-11-07', 'seller')).resolves.toEqual([])

    // Crear categoría y producto para poder recibir lotes
    const category = await fake.createCategory({
      name: 'Cervezas',
      expiryAlertDays: 30,
    })
    expect(category.ok).toBe(true)
    if (!category.ok) return

    const product = await fake.createProduct({
      name: 'Cerveza 620 ml',
      categoryId: category.value.id,
      priceCents: 1500,
      costCents: 900,
      minStock: 6,
      isFavorite: true,
      active: true,
    })
    expect(product.ok).toBe(true)
    if (!product.ok) return

    // Recibir dos lotes con fechas diferentes para probar PEPS
    const loteA = await fake.receiveLot({
      productId: product.value.id,
      quantity: 5,
      expiryDate: '2026-12-10',
      unitCostCents: 800,
      userId: 'user-1',
    })
    expect(loteA.ok).toBe(true)
    if (!loteA.ok) return

    const loteB = await fake.receiveLot({
      productId: product.value.id,
      quantity: 2,
      expiryDate: '2026-12-05',
      unitCostCents: 900,
      userId: 'user-1',
    })
    expect(loteB.ok).toBe(true)
    if (!loteB.ok) return

    // El stock total es 7 (ninguno vencido a 2026-11-20)
    const stock = await fake.getStock(product.value.id, '2026-11-20')
    expect(stock).toBe(7)

    // PEPS: asigna primero el lote que vence antes (loteB)
    const allocation = await fake.allocateForSale(product.value.id, 3, '2026-11-20')
    expect(allocation.ok).toBe(true)
    if (!allocation.ok) return
    expect(allocation.value).toHaveLength(2)
    expect(allocation.value[0]!.lotId).toBe(loteB.value.id)
    expect(allocation.value[0]!.quantity).toBe(2)
    expect(allocation.value[1]!.lotId).toBe(loteA.value.id)
    expect(allocation.value[1]!.quantity).toBe(1)

    // Registrar merma en el lote que vence antes
    const waste = await fake.registerWaste({
      lotId: loteB.value.id,
      quantity: 1,
      reason: 'broken',
      userId: 'user-1',
    })
    expect(waste.ok).toBe(true)
    if (!waste.ok) return

    // Ajuste de stock
    const adjustment = await fake.adjustStock({
      lotId: loteA.value.id,
      delta: -1,
      reason: 'Conteo físico',
      userId: 'user-1',
    })
    expect(adjustment.ok).toBe(true)
    if (!adjustment.ok) return

    // Stock después de merma y ajuste: 7 - 1 - 1 = 5
    const stockFinal = await fake.getStock(product.value.id, '2026-11-20')
    expect(stockFinal).toBe(5)

    // CRUD de categorías y productos funciona
    const updatedCategory = await fake.updateCategory({
      id: category.value.id,
      name: 'Vinos',
    })
    expect(updatedCategory.ok).toBe(true)

    const updatedProduct = await fake.updateProduct({
      id: product.value.id,
      active: false,
    })
    expect(updatedProduct.ok).toBe(true)

    const deletedProduct = await fake.deleteProduct(product.value.id)
    expect(deletedProduct.ok).toBe(true)

    // Categoría sin productos se puede eliminar
    const emptyCategory = await fake.createCategory({
      name: 'Vacía',
      expiryAlertDays: 30,
    })
    expect(emptyCategory.ok).toBe(true)
    if (!emptyCategory.ok) return

    const deletedCategory = await fake.deleteCategory(emptyCategory.value.id)
    expect(deletedCategory.ok).toBe(true)
  })

  it('no importa la implementación SQLite', () => {
    expect(fakeSource).not.toMatch(/from ['"].*\/storage\/sqlite/)
  })
})
