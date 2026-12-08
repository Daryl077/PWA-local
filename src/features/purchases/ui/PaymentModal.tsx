import { useId } from 'react'
import type { CreditPurchaseSummary } from '../domain/credit-alerts'
import { formatBs } from './format'

export type PaymentModalProps = {
  credit: CreditPurchaseSummary
  amountBs: string
  note: string
  formError: string | null
  isSaving: boolean
  onAmountChange: (val: string) => void
  onNoteChange: (val: string) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function PaymentModal({
  credit,
  amountBs,
  note,
  formError,
  isSaving,
  onAmountChange,
  onNoteChange,
  onClose,
  onSubmit,
}: PaymentModalProps) {
  const amountId = useId()
  const noteId = useId()

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-xs"
      data-testid="payment-modal"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-xl font-bold text-stone-900">Registrar Abono a Proveedor</h2>
        <p className="mt-1 text-xs text-stone-500">
          Proveedor: <strong>{credit.supplierName}</strong>
        </p>

        <div className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
          <div>Total compra: {formatBs(credit.totalCents)}</div>
          <div>Ya pagado: {formatBs(credit.paidCents)}</div>
          <div className="mt-1 font-bold text-stone-900">
            Saldo pendiente: {formatBs(credit.balanceCents)}
          </div>
        </div>

        {formError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            {formError}
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor={amountId} className="block text-xs font-semibold uppercase text-stone-700">
              Monto del Abono (Bs) *
            </label>
            <input
              id={amountId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              value={amountBs}
              onChange={(e) => onAmountChange(e.target.value)}
              placeholder={`Máximo ${formatBs(credit.balanceCents)}`}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              data-testid="input-payment-amount"
            />
          </div>

          <div>
            <label htmlFor={noteId} className="block text-xs font-semibold uppercase text-stone-700">
              Nota o Comprobante
            </label>
            <input
              id={noteId}
              type="text"
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="Ej. Recibo de caja Nro 451"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900"
              data-testid="input-payment-note"
            />
          </div>

          <div className="mt-6 flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[44px] rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-stone-800"
              data-testid="btn-submit-payment"
            >
              {isSaving ? 'Guardando...' : 'Confirmar Abono'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
