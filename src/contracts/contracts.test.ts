import { describe, expect, expectTypeOf, it } from 'vitest'

import type { AppError, Result } from './common'
import type {
  CashSession,
  Customer,
  CustomerPayment,
  Payment,
  Role,
  Sale,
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
  CustomerOption,
  CustomerReceivable,
  CustomersService,
  ExpiringLot,
  InventoryService,
  NewPayment,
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

  it('el crédito conserva cliente y vencimiento, y sus abonos son registros completos', () => {
    const customer: Customer = {
      id: 'customer-1',
      name: 'Cliente de prueba',
      phone: '70000000',
      creditLimitCents: 50000,
      creditDays: 15,
      active: true,
    }
    const payment: Payment = { type: 'credit', customerId: customer.id, dueDate: '2026-12-22' }
    const newPayment: NewPayment = { type: 'credit', customerId: customer.id }
    const customerPayment: CustomerPayment = {
      id: 'customer-payment-1',
      customerId: customer.id,
      saleId: 'sale-1',
      amountCents: 1000,
      method: 'cash',
      paidAt: '2026-12-07T10:00:00.000Z',
      userId: 'seller-1',
    }

    expect([payment.type, newPayment.type, customerPayment.amountCents]).toEqual(['credit', 'credit', 1000])

    // @ts-expect-error La venta a crédito siempre identifica cliente y vencimiento.
    const incompleteCredit: Payment = { type: 'credit', customerId: customer.id }
    expect(incompleteCredit.type).toBe('credit')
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
    expectTypeOf<Storage['repositories']['customers']>().toEqualTypeOf<Repository<Customer>>()
    expectTypeOf<Storage['repositories']['customerPayments']>().toEqualTypeOf<
      AppendOnlyRepository<CustomerPayment>
    >()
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
      | 'customers'
      | 'customerPayments'
    >()
  })

  it('CustomersService limita el resumen de consulta y Caja separa crédito de efectivo', () => {
    expectTypeOf<CustomerOption>().toEqualTypeOf<{
      id: string
      name: string
      availableCreditCents: number
    }>()
    expectTypeOf<Awaited<ReturnType<CustomersService['listCustomerOptions']>>>().toEqualTypeOf<
      CustomerOption[]
    >()
    expectTypeOf<CashSessionSummary['creditSalesCents']>().toEqualTypeOf<number>()
    expectTypeOf<CashSessionSummary['customerPaymentsCashCents']>().toEqualTypeOf<number>()
    expectTypeOf<Parameters<CustomersService['createCustomer']>[0]['creditDays']>().toEqualTypeOf<
      number | undefined
    >()
    expectTypeOf<Parameters<CustomersService['registerPayment']>[0]>().toEqualTypeOf<
      | { customerId: string; amountCents: number; method: 'cash' }
      | { customerId: string; amountCents: number; method: 'qr'; receiptConfirmed: true }
    >()
    expectTypeOf<Awaited<ReturnType<ReportsService['getReceivables']>>>().toEqualTypeOf<
      Result<CustomerReceivable[]>
    >()
    expectTypeOf<CustomerReceivable['aging']>().toEqualTypeOf<{
      days0To30Cents: number
      days31To60Cents: number
      days61To90Cents: number
      over90DaysCents: number
    }>()
  })
})
