import type { SupplierPayment } from '../../../contracts/entities'
import type { CreditPurchaseSummary } from '../domain/credit-alerts'
import { formatBs } from './format'

export type CreditsTabProps = {
  items: CreditPurchaseSummary[]
  allPayments: SupplierPayment[]
  onOpenPaymentModal: (credit: CreditPurchaseSummary) => void
}

function CreditBadge({ status, daysUntilDue }: { status: string; daysUntilDue?: number }) {
  if (status === 'overdue') {
    return (
      <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
        🚨 Vencido hace {Math.abs(daysUntilDue ?? 0)} días
      </span>
    )
  }
  if (status === 'due_soon') {
    return (
      <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">
        ⚠️ Vence {daysUntilDue === 0 ? 'hoy' : `en ${daysUntilDue} días`}
      </span>
    )
  }
  if (status === 'paid') {
    return (
      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
        ✓ Liquidado
      </span>
    )
  }
  return null
}

function CreditCard({
  credit,
  payments,
  onOpenPayment,
}: {
  credit: CreditPurchaseSummary
  payments: SupplierPayment[]
  onOpenPayment: () => void
}) {
  const isOverdue = credit.status === 'overdue'
  const isDueSoon = credit.status === 'due_soon'
  const isPaid = credit.status === 'paid'

  const borderClass = isOverdue
    ? 'border-red-300 bg-red-50/50'
    : isDueSoon
    ? 'border-amber-300 bg-amber-50/50'
    : 'border-stone-200 bg-white'

  return (
    <div
      className={`rounded-2xl border p-4 shadow-sm transition ${borderClass}`}
      data-testid={`credit-card-${credit.purchaseId}`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-stone-900">
              {credit.supplierName ?? 'Proveedor Desconocido'}
            </span>
            <CreditBadge status={credit.status} daysUntilDue={credit.daysUntilDue} />
          </div>
          <div className="mt-1 text-xs text-stone-600">
            Fecha compra: {credit.createdAt.slice(0, 10)} · Vencimiento: {credit.dueDate}
          </div>
        </div>

        <div className="text-right">
          <div className="text-sm font-semibold text-stone-600">
            Total: {formatBs(credit.totalCents)}
          </div>
          <div className="text-base font-bold text-stone-900">
            Saldo: {formatBs(credit.balanceCents)}
          </div>
        </div>
      </div>

      {payments.length > 0 && (
        <div className="mt-3 border-t border-stone-200/60 pt-2">
          <span className="text-xs font-semibold text-stone-600">Historial de abonos:</span>
          <div className="mt-1 space-y-1">
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between text-xs text-stone-600">
                <span>
                  {p.paidAt.slice(0, 10)} — {p.note || 'Abono'}
                </span>
                <span className="font-medium text-emerald-700">+{formatBs(p.amountCents)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!isPaid && (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onOpenPayment}
            className="min-h-[44px] rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800"
            data-testid={`btn-pay-credit-${credit.purchaseId}`}
          >
            + Registrar Abono
          </button>
        </div>
      )}
    </div>
  )
}

export function CreditsTab({ items, allPayments, onOpenPaymentModal }: CreditsTabProps) {
  if (items.length === 0) {
    return (
      <div
        className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500"
        data-testid="tab-credits-content"
      >
        No hay compras a crédito registradas.
      </div>
    )
  }

  return (
    <div className="space-y-3" data-testid="tab-credits-content">
      {items.map((credit) => (
        <CreditCard
          key={credit.purchaseId}
          credit={credit}
          payments={allPayments.filter((p) => p.purchaseId === credit.purchaseId)}
          onOpenPayment={() => onOpenPaymentModal(credit)}
        />
      ))}
    </div>
  )
}
