import { describe, expect, expectTypeOf, it } from 'vitest'

import type { Sale } from '../../contracts/entities'
import type { SalesService } from '../../contracts/services'
import { createSalesFake } from './fake'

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

  it('el fake registra combos con precio y copia de sus componentes', async () => {
    const sales = createSalesFake({
      combosById: {
        'combo-1': {
          id: 'combo-1', name: 'Combo', priceCents: 9000, active: true,
          components: [{ productId: 'ron', quantity: 1 }, { productId: 'cola', quantity: 2 }],
        },
      },
      pricesByProductId: { ron: 8000, cola: 1500 },
      now: () => NOW,
    })

    const result = await sales.registerSale({
      id: 'sale-combo-fake', sellerId: 'seller-1',
      lines: [{ type: 'combo', comboId: 'combo-1', quantity: 1 }],
      payment: { type: 'qr', receiptConfirmed: true },
    }, '2026-12-01')

    expect(result).toMatchObject({
      ok: true,
      value: { totalCents: 9000, lines: [{ type: 'combo', comboId: 'combo-1', components: [
        { productId: 'ron', quantity: 1, normalUnitPriceCents: 8000 },
        { productId: 'cola', quantity: 2, normalUnitPriceCents: 1500 },
      ] }] },
    })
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
