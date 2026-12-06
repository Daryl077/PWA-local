import { describe, expect, it } from 'vitest'
import type { Purchase, Supplier } from '../../../contracts/entities'
import {
  analyzeCreditPurchases,
  daysBetween,
  getCreditStatus,
} from './credit-alerts'

describe('credit-alerts (RF-COM-07)', () => {
  it('calcula días entre dos fechas correctamente', () => {
    expect(daysBetween('2026-11-01', '2026-12-01')).toBe(30)
    expect(daysBetween('2026-12-01', '2026-11-01')).toBe(-30)
    expect(daysBetween('2026-11-30', '2026-11-30')).toBe(0)
  })

  it('determina estado pagado si balanceCents es 0 o negativo', () => {
    expect(getCreditStatus('2026-11-01', 0, '2026-11-30')).toBe('paid')
    expect(getCreditStatus('2026-12-15', 0, '2026-11-30')).toBe('paid')
  })

  it('determina estado vencido (overdue) si dueDate < today y saldo > 0', () => {
    expect(getCreditStatus('2026-11-20', 5000, '2026-11-30')).toBe('overdue')
  })

  it('determina estado próximo a vencer (due_soon) si faltan <= alertDays', () => {
    // Vence hoy (0 días)
    expect(getCreditStatus('2026-11-30', 5000, '2026-11-30', 7)).toBe('due_soon')
    // Vence en 5 días
    expect(getCreditStatus('2026-12-05', 5000, '2026-11-30', 7)).toBe('due_soon')
    // Vence en 7 días
    expect(getCreditStatus('2026-12-07', 5000, '2026-11-30', 7)).toBe('due_soon')
  })

  it('determina estado al día (current) si faltan más de alertDays', () => {
    // Vence en 10 días
    expect(getCreditStatus('2026-12-10', 5000, '2026-11-30', 7)).toBe('current')
  })

  it('analiza lista de compras y agrupa alertas y saldos', () => {
    const suppliers: Supplier[] = [
      { id: 'sup-1', name: 'Cervecería Boliviana', phone: '70011223', orderChannel: 'WhatsApp', notes: '', active: true },
    ]

    const purchases: Purchase[] = [
      // 1. Crédito vencido: vence 2026-11-20, saldo 1.500 Bs (150000 centavos)
      {
        id: 'p-1',
        supplierId: 'sup-1',
        paymentTerm: 'credit',
        dueDate: '2026-11-20',
        lines: [],
        totalCents: 200000,
        paidCents: 50000,
        notes: '',
        userId: 'u-1',
        createdAt: '2026-11-01T10:00:00Z',
      },
      // 2. Crédito próximo a vencer: vence 2026-12-03, saldo 800 Bs
      {
        id: 'p-2',
        supplierId: 'sup-1',
        paymentTerm: 'credit',
        dueDate: '2026-12-03',
        lines: [],
        totalCents: 80000,
        paidCents: 0,
        notes: '',
        userId: 'u-1',
        createdAt: '2026-11-15T10:00:00Z',
      },
      // 3. Crédito al día: vence 2026-12-25, saldo 500 Bs
      {
        id: 'p-3',
        supplierId: 'sup-1',
        paymentTerm: 'credit',
        dueDate: '2026-12-25',
        lines: [],
        totalCents: 50000,
        paidCents: 0,
        notes: '',
        userId: 'u-1',
        createdAt: '2026-11-25T10:00:00Z',
      },
      // 4. Crédito pagado: vence 2026-11-10, saldo 0
      {
        id: 'p-4',
        supplierId: 'sup-1',
        paymentTerm: 'credit',
        dueDate: '2026-11-10',
        lines: [],
        totalCents: 60000,
        paidCents: 60000,
        notes: '',
        userId: 'u-1',
        createdAt: '2026-11-05T10:00:00Z',
      },
      // 5. Compra al contado: debe ser ignorada en el análisis de créditos
      {
        id: 'p-5',
        supplierId: 'sup-1',
        paymentTerm: 'cash',
        lines: [],
        totalCents: 30000,
        paidCents: 30000,
        notes: '',
        userId: 'u-1',
        createdAt: '2026-11-28T10:00:00Z',
      },
    ]

    const summary = analyzeCreditPurchases(purchases, '2026-11-30', suppliers, 7)

    expect(summary.overdueCount).toBe(1)
    expect(summary.dueSoonCount).toBe(1)
    expect(summary.currentCount).toBe(1)
    expect(summary.paidCount).toBe(1)
    expect(summary.totalPendingCents).toBe(150000 + 80000 + 50000)
    expect(summary.items).toHaveLength(4)
    // El primer item debe ser el vencido
    const firstItem = summary.items[0]
    expect(firstItem?.purchaseId).toBe('p-1')
    expect(firstItem?.status).toBe('overdue')
    expect(firstItem?.supplierName).toBe('Cervecería Boliviana')
  })
})
