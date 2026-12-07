import { describe, expect, expectTypeOf, it } from 'vitest'

import type { Customer, Sale } from '../../contracts/entities'
import type { CustomersService, SalesService } from '../../contracts/services'
import { createCustomersFake, createSalesFake } from './fake'

const NOW = '2026-12-01T15:00:00.000Z'

function createSale(overrides: Partial<Sale> = {}): Sale {
  return {
    id: 'sale-1',
    cashSessionId: 'session-a',
    sellerId: 'seller-1',
    lines: [],
    totalCents: 0,
    payment: { type: 'qr', receiptConfirmed: true },
    createdAt: NOW,
    ...overrides,
  }
}

describe('createSalesFake', () => {
  it('implementa la interfaz SalesService', () => {
    const sales = createSalesFake()

    expectTypeOf(sales).toMatchTypeOf<SalesService>()
  })

  it('registra una venta con vuelto y precios precargados', async () => {
    const sales = createSalesFake({ pricesByProductId: { 'prod-1': 1500 }, now: () => NOW })

    const result = await sales.registerSale(
      {
        id: 'sale-fake',
        sellerId: 'seller-1',
        lines: [{ productId: 'prod-1', quantity: 3 }],
        payment: { type: 'cash', receivedCents: 5000 },
      },
      '2026-12-01',
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.totalCents).toBe(4500)
    expect(result.value.payment).toEqual({ type: 'cash', receivedCents: 5000, changeCents: 500 })
    expect(await sales.listSales()).toHaveLength(1)
  })

  it('no duplica una venta con el mismo id', async () => {
    const sales = createSalesFake({ pricesByProductId: { 'prod-1': 1500 }, now: () => NOW })
    const input = {
      id: 'sale-fake',
      sellerId: 'seller-1',
      lines: [{ productId: 'prod-1', quantity: 1 }],
      payment: { type: 'qr' as const, receiptConfirmed: true as const },
    }

    await sales.registerSale(input, '2026-12-01')
    await sales.registerSale(input, '2026-12-01')

    expect(await sales.listSales()).toHaveLength(1)
  })

  it('filtra las ventas precargadas por turno y fecha', async () => {
    const sales = createSalesFake({
      initialSales: [
        createSale({ id: 'sale-1', cashSessionId: 'session-a' }),
        createSale({
          id: 'sale-2',
          cashSessionId: 'session-b',
          createdAt: '2026-12-02T10:00:00.000Z',
        }),
      ],
    })

    expect((await sales.listSales({ cashSessionId: 'session-a' })).map((sale) => sale.id)).toEqual([
      'sale-1',
    ])
    expect(
      (await sales.listSales({ from: '2026-12-02T00:00:00.000Z' })).map((sale) => sale.id),
    ).toEqual(['sale-2'])
  })

  it('rechaza la venta cuando la caja está cerrada', async () => {
    const sales = createSalesFake({ hasOpenCashSession: false })

    const result = await sales.registerSale(
      {
        id: 'sale-closed',
        sellerId: 'seller-1',
        lines: [{ productId: 'prod-1', quantity: 1 }],
        payment: { type: 'qr', receiptConfirmed: true },
      },
      '2026-12-01',
    )

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.code).toBe('NO_OPEN_CASH_SESSION')
  })
})

describe('createCustomersFake', () => {
  it('implementa CustomersService y expone el saldo disponible con permisos', async () => {
    const customer: Customer = {
      id: 'customer-1', name: 'Cliente', phone: '', creditLimitCents: 10000, creditDays: 15, active: true,
    }
    const creditSale = createSale({
      payment: { type: 'credit', customerId: customer.id, dueDate: '2026-12-16' },
      totalCents: 6000,
    })
    const customers = createCustomersFake({
      initialCustomers: [customer],
      initialSales: [creditSale],
      initialCustomerPayments: [{
        id: 'payment-1', customerId: customer.id, amountCents: 1500,
        method: 'cash', paidAt: NOW, userId: 'seller-1',
      }],
      can: (action) => action === 'view_stock',
    })

    expectTypeOf(customers).toMatchTypeOf<CustomersService>()
    await expect(customers.listCustomerOptions()).resolves.toEqual([
      { id: customer.id, name: customer.name, availableCreditCents: 5500 },
    ])
    await expect(customers.listCustomers()).resolves.toEqual([])
    const denied = await customers.createCustomer({ name: 'Otro', phone: '', creditLimitCents: 0 })
    expect(denied.ok).toBe(false)
  })

  it('crea clientes con plazo predeterminado y permite editarlos como Dueño', async () => {
    const customers = createCustomersFake({ newId: () => 'customer-new' })
    const created = await customers.createCustomer({
      name: '  Cliente nuevo  ', phone: '', creditLimitCents: 2500,
    })

    expect(created).toEqual({
      ok: true,
      value: {
        id: 'customer-new', name: 'Cliente nuevo', phone: '',
        creditLimitCents: 2500, creditDays: 15, active: true,
      },
    })
    const updated = await customers.updateCustomer({ id: 'customer-new', active: false })
    expect(updated.ok && updated.value.active).toBe(false)
  })

  it('registra abonos confirmados hasta el saldo pendiente', async () => {
    const customer: Customer = {
      id: 'customer-1', name: 'Cliente', phone: '', creditLimitCents: 10000, creditDays: 15, active: true,
    }
    const customers = createCustomersFake({
      initialCustomers: [customer],
      initialSales: [createSale({
        totalCents: 3000,
        payment: { type: 'credit', customerId: customer.id, dueDate: '2026-12-16' },
      })],
      now: () => NOW,
      newId: () => 'payment-1',
    })

    const result = await customers.registerPayment({ customerId: customer.id, amountCents: 3000, method: 'cash' })

    expect(result).toEqual({
      ok: true,
      value: {
        id: 'payment-1', customerId: customer.id, amountCents: 3000,
        method: 'cash', paidAt: NOW, userId: 'fake-user',
      },
    })
    const excessive = await customers.registerPayment({ customerId: customer.id, amountCents: 1, method: 'cash' })
    expect(excessive.ok).toBe(false)
  })
})
