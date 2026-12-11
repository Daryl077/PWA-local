import { describe, expect, expectTypeOf, it } from 'vitest'

import type { AppError, Result } from './common'
import type {
  CashSession,
  Combo,
  Payment,
  ProductImage,
  ProductPresentation,
  Role,
  Sale,
  SaleLine,
  StockMovement,
  UserInfo,
  UserRecord,
} from './entities'
import type {
  Action,
  AuthService,
  BackupService,
  CashService,
  CashSessionSummary,
  ExpiringLot,
  InventoryService,
  NewPurchase,
  PurchasesService,
  ReportsService,
  SalesService,
} from './services'
import type { AppendOnlyRepository, Repository, Storage, StorageSnapshot } from './storage'

const error: AppError = {
  code: 'STOCK_INSUFFICIENT',
  what: 'No hay stock suficiente.',
  why: 'Se pidieron 3 botellas y solo quedan 2.',
  how: 'Reduce la cantidad o recibe un lote nuevo.',
}

describe('tipos base', () => {
  it('Result distingue el éxito del error sin lanzar excepciones', () => {
    const success: Result<number> = { ok: true, value: 2 }
    const failure: Result<number> = { ok: false, error }

    expect(success.ok ? success.value : null).toBe(2)
    expect(failure.ok ? null : failure.error.code).toBe('STOCK_INSUFFICIENT')
  })

  it('rechaza un Result incompleto', () => {
    // @ts-expect-error Un Result exitoso siempre trae value.
    const withoutValue: Result<number> = { ok: true }
    // @ts-expect-error Un Result fallido siempre trae error.
    const withoutError: Result<number> = { ok: false }

    expect([withoutValue, withoutError]).toHaveLength(2)
  })
})

describe('entidades del dominio', () => {
  it('solo existen los roles Dueño y Vendedor', () => {
    expectTypeOf<Role>().toEqualTypeOf<'owner' | 'seller'>()
    // @ts-expect-error No hay rol de administrador.
    expectTypeOf<'admin'>().toMatchTypeOf<Role>()
  })

  it('UserInfo no expone el hash de la contraseña', () => {
    expectTypeOf<keyof UserInfo>().toEqualTypeOf<'id' | 'name' | 'role' | 'active'>()
    expectTypeOf<keyof UserRecord>().toEqualTypeOf<
      'id' | 'name' | 'role' | 'active' | 'passwordHash'
    >()
  })

  it('un movimiento de venta exige saleId y se puede distinguir', () => {
    const movement: StockMovement = {
      id: 'mov-1',
      productId: 'prod-1',
      lotId: 'lot-1',
      occurredAt: '2026-10-27T10:00:00.000Z',
      userId: 'user-1',
      type: 'sale',
      quantity: 2,
      saleId: 'sale-1',
    }

    expect(movement.type === 'sale' ? movement.saleId : null).toBe('sale-1')

    // @ts-expect-error Una venta sin saleId no se puede registrar.
    const withoutSaleId: StockMovement = {
      id: 'mov-2',
      productId: 'prod-1',
      lotId: 'lot-1',
      occurredAt: '2026-10-27T10:00:00.000Z',
      userId: 'user-1',
      type: 'sale',
      quantity: 1,
    }

    expect(withoutSaleId.type).toBe('sale')
  })

  it('el cobro por QR solo existe con el comprobante confirmado', () => {
    const payment: Payment = { type: 'qr', receiptConfirmed: true }
    expect(payment.receiptConfirmed).toBe(true)

    // @ts-expect-error El vendedor debe confirmar el comprobante.
    const unconfirmed: Payment = { type: 'qr', receiptConfirmed: false }
    expect(unconfirmed.type).toBe('qr')
  })

  it('permite presentaciones con tamaño entero desde dos unidades', () => {
    const presentation: ProductPresentation = {
      id: 'presentation-1',
      productId: 'product-1',
      name: 'Caja x12',
      unitsPerPresentation: 12,
      priceCents: 15000,
      active: true,
    }
    expect(presentation.unitsPerPresentation).toBeGreaterThanOrEqual(2)

  })

  it('describe combos, imágenes JPEG y líneas de venta discriminadas', () => {
    const combo: Combo = {
      id: 'combo-1',
      name: 'Combo ron',
      priceCents: 9000,
      active: true,
      components: [{ productId: 'ron-1', quantity: 1 }, { productId: 'cola-1', quantity: 1 }],
    }
    const image: ProductImage = {
      id: 'image-1',
      productId: 'ron-1',
      mimeType: 'image/jpeg',
      dataBase64: '/9j/4AAQSkZJRg==',
      createdAt: '2026-12-08T10:00:00.000Z',
    }
    const lines: SaleLine[] = [
      {
        type: 'product', productId: 'ron-1', lotId: 'lot-1', quantity: 1,
        unitPriceCents: 8000, unitCostCents: 5000, stockMovementIds: ['movement-1'],
      },
      {
        type: 'presentation', presentationId: 'presentation-1', productId: 'ron-1',
        quantity: 1, unitsPerPresentation: 12, unitPriceCents: 15000,
        stockMovementIds: ['movement-2'],
      },
      {
        type: 'combo', comboId: combo.id, quantity: 1, unitPriceCents: combo.priceCents,
        components: combo.components.map(({ productId, quantity }) => ({ productId, quantity, normalUnitPriceCents: 8000 })),
        stockMovementIds: ['movement-3', 'movement-4'],
      },
    ]

    expect(image.mimeType).toBe('image/jpeg')
    expect(lines.map((line) => line.type)).toEqual(['product', 'presentation', 'combo'])

  })
})

describe('servicios y almacenamiento', () => {
  it('el contrato de compras acepta IDs de idempotencia para compras y abonos', () => {
    const purchase: NewPurchase = {
      id: 'purchase-once',
      supplierId: 'supplier-1',
      paymentTerm: 'cash',
      lines: [],
      userId: 'owner-1',
    }
    const payment: Parameters<PurchasesService['registerSupplierPayment']>[0] = {
      id: 'payment-once',
      purchaseId: 'purchase-once',
      amountCents: 500,
      userId: 'owner-1',
    }

    expect([purchase.id, payment.id]).toEqual(['purchase-once', 'payment-once'])
  })

  it('AuthService expone las acciones permitidas para el usuario actual', () => {
    expectTypeOf<AuthService['can']>().toEqualTypeOf<(action: Action) => boolean>()
    expectTypeOf<Action>().toEqualTypeOf<
      | 'sell'
      | 'view_stock'
      | 'open_own_cash'
      | 'view_costs'
      | 'edit_prices'
      | 'adjust_stock'
      | 'manage_sellers'
      | 'view_reports'
      | 'make_backup'
      | 'receive_lot'
      | 'edit_lots'
      | 'register_waste'
      | 'manage_categories'
      | 'manage_products'
      | 'manage_purchases'
      | 'change_own_password'
    >()
  })

  it('InventoryService, CashService, PurchasesService y ReportsService devuelven los tipos del contrato', () => {
    expectTypeOf<Awaited<ReturnType<InventoryService['listExpiringLots']>>>().toEqualTypeOf<
      ExpiringLot[]
    >()
    expectTypeOf<
      Awaited<ReturnType<CashService['getOpenSession']>>
    >().toEqualTypeOf<CashSession | null>()
    expectTypeOf<Awaited<ReturnType<SalesService['registerSale']>>>().toEqualTypeOf<Result<Sale>>()
    expectTypeOf<Awaited<ReturnType<BackupService['importBackup']>>>().toEqualTypeOf<
      Result<{ restoredTables: number; usersNeedingPassword: number }>
    >()
    expectTypeOf<Awaited<ReturnType<PurchasesService['listSuppliers']>>>().toBeArray()
    expectTypeOf<Awaited<ReturnType<ReportsService['getDailyShiftSummary']>>>().toBeObject()
  })

  it('Repositories usa las entidades reales y los movimientos son inmutables', () => {
    expectTypeOf<Storage['repositories']['users']>().toEqualTypeOf<Repository<UserRecord>>()
    expectTypeOf<Storage['repositories']['sales']>().toEqualTypeOf<AppendOnlyRepository<Sale>>()
    expectTypeOf<Storage['repositories']['stockMovements']>().toEqualTypeOf<
      AppendOnlyRepository<StockMovement>
    >()
    expectTypeOf<Storage['repositories']['presentations']>().toEqualTypeOf<Repository<ProductPresentation>>()
    expectTypeOf<Storage['repositories']['combos']>().toEqualTypeOf<Repository<Combo>>()
    expectTypeOf<Storage['repositories']['productImages']>().toEqualTypeOf<Repository<ProductImage>>()
    expectTypeOf<keyof StorageSnapshot>().toEqualTypeOf<
      | 'users'
      | 'categories'
      | 'products'
      | 'lots'
      | 'stockMovements'
      | 'sales'
      | 'cashSessions'
      | 'cashExpenses'
      | 'settings'
      | 'suppliers'
      | 'purchases'
      | 'supplierPayments'
      | 'presentations'
      | 'combos'
      | 'productImages'
    >()
  })

  it('contratos eliminan saldos de clientes y mantienen los totales de efectivo/QR', () => {
    expectTypeOf<keyof CashSessionSummary>().toEqualTypeOf<
      'session' | 'cashSalesCents' | 'qrSalesCents' | 'totalSalesCents' | 'expensesCents' | 'expectedCashCents'
    >()
    expectTypeOf<keyof ReportsService>().toEqualTypeOf<
      'getDailyShiftSummary' | 'getProductProfits' | 'getWasteAndExpiryReport'
    >()
  })
})
