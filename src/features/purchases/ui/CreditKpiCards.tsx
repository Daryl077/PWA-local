import type { CreditAlertsSummary } from '../domain/credit-alerts'
import { formatBs } from './format'

export type CreditKpiCardsProps = {
  summary: CreditAlertsSummary
}

export function CreditKpiCards({ summary }: CreditKpiCardsProps) {
  return (
    <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
      {/* Vencidos */}
      <div
        className={`rounded-2xl border p-4 shadow-sm transition ${
          summary.overdueCount > 0
            ? 'border-red-300 bg-red-50 text-red-900'
            : 'border-stone-200 bg-white text-stone-800'
        }`}
        data-testid="kpi-overdue"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-red-700">
            Créditos Vencidos
          </span>
          <span className="text-lg">🚨</span>
        </div>
        <div className="mt-2 text-2xl font-bold">
          {summary.overdueCount} {summary.overdueCount === 1 ? 'cuenta' : 'cuentas'}
        </div>
        <p className="mt-1 text-xs opacity-80">Requieren pago inmediato</p>
      </div>

      {/* Próximos a vencer */}
      <div
        className={`rounded-2xl border p-4 shadow-sm transition ${
          summary.dueSoonCount > 0
            ? 'border-amber-300 bg-amber-50 text-amber-900'
            : 'border-stone-200 bg-white text-stone-800'
        }`}
        data-testid="kpi-due-soon"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Próximos a Vencer
          </span>
          <span className="text-lg">⚠️</span>
        </div>
        <div className="mt-2 text-2xl font-bold">
          {summary.dueSoonCount} {summary.dueSoonCount === 1 ? 'cuenta' : 'cuentas'}
        </div>
        <p className="mt-1 text-xs opacity-80">Vencen en 7 días o menos</p>
      </div>

      {/* Saldo total pendiente */}
      <div
        className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm text-stone-800"
        data-testid="kpi-total-debt"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-stone-600">
            Deuda Total a Proveedores
          </span>
          <span className="text-lg">💳</span>
        </div>
        <div className="mt-2 text-2xl font-bold text-stone-900">
          {formatBs(summary.totalPendingCents)}
        </div>
        <p className="mt-1 text-xs text-stone-500">Saldo pendiente de abono</p>
      </div>
    </div>
  )
}
