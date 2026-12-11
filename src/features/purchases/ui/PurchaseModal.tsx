import { useId } from 'react'
import type { Id, IsoDate } from '../../../contracts/common'
import type { ProductPresentation, Supplier } from '../../../contracts/entities'
import type { ProductView } from '../../../contracts/services'
import { calculatePackagePricing } from '../domain/package-pricing'
import { formatBs, parseBsToCents } from './format'

export type NewPurchaseLineState = {
  productId: Id
  /** Vacío significa compra por unidad. */
  presentationId: string
  quantity: number
  unitCostBs: string
  packageQuantity: number
  packagePriceBs: string
  expiryDate: IsoDate
  acceptExpired?: boolean
}

export type PurchaseFormState = {
  id: Id
  supplierId: Id
  paymentTerm: 'cash' | 'credit'
  dueDate: IsoDate
  initialPaidBs: string
  notes: string
  lines: NewPurchaseLineState[]
}

export type PurchaseModalProps = {
  suppliers: Supplier[]
  products: ProductView[]
  presentations: ProductPresentation[]
  form: PurchaseFormState
  formError: string | null
  isSaving: boolean
  totalCents: number
  onChange: (updated: PurchaseFormState) => void
  onAddLine: () => void
  onRemoveLine: (index: number) => void
  onUpdateLine: (index: number, updates: Partial<NewPurchaseLineState>) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

function PurchaseLineRow({
  line,
  index,
  products,
  presentations,
  onUpdate,
  onRemove,
}: {
  line: NewPurchaseLineState
  index: number
  products: ProductView[]
  presentations: ProductPresentation[]
  onUpdate: (updates: Partial<NewPurchaseLineState>) => void
  onRemove: () => void
}) {
  const productPresentations = presentations.filter(
    (presentation) => presentation.productId === line.productId && presentation.active,
  )
  const selectedPresentation = productPresentations.find(
    (presentation) => presentation.id === line.presentationId,
  )

  const packagePriceCents = parseBsToCents(line.packagePriceBs)
  const pricing =
    selectedPresentation && packagePriceCents !== null
      ? calculatePackagePricing({
          packageQuantity: line.packageQuantity,
          packagePriceCents,
          unitsPerPresentation: selectedPresentation.unitsPerPresentation,
        })
      : null

  function changeProduct(productId: Id) {
    onUpdate({
      productId,
      presentationId: '',
      quantity: 1,
      unitCostBs: '',
      packageQuantity: 1,
      packagePriceBs: '',
    })
  }

  function changePresentation(presentationId: string) {
    onUpdate({
      presentationId,
      quantity: 1,
      unitCostBs: '',
      packageQuantity: 1,
      packagePriceBs: '',
    })
  }

  return (
    <div
      className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3"
      data-testid={`purchase-line-${index}`}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
        <div className="sm:col-span-5">
          <label
            htmlFor={`line-prod-${index}`}
            className="block text-[10px] font-semibold uppercase text-stone-500"
          >
            Producto
          </label>
          <select
            id={`line-prod-${index}`}
            value={line.productId}
            onChange={(e) => changeProduct(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
            data-testid={`select-line-product-${index}`}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-5">
          <label
            htmlFor={`line-presentation-${index}`}
            className="block text-[10px] font-semibold uppercase text-stone-500"
          >
            Compra por
          </label>
          <select
            id={`line-presentation-${index}`}
            value={line.presentationId}
            onChange={(e) => changePresentation(e.target.value)}
            className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
            data-testid={`select-line-presentation-${index}`}
          >
            <option value="">Unidad</option>
            {productPresentations.map((presentation) => (
              <option key={presentation.id} value={presentation.id}>
                {presentation.name} x{presentation.unitsPerPresentation}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-end sm:col-span-2">
          <button
            type="button"
            onClick={onRemove}
            className="min-h-[44px] text-xs font-bold text-red-600 hover:text-red-800"
            data-testid={`btn-remove-line-${index}`}
          >
            ✕
          </button>
        </div>
      </div>

      {productPresentations.length === 0 && (
        <p className="text-[11px] text-stone-500" data-testid={`line-no-presentations-${index}`}>
          Crea una presentación del producto para comprar por paquete.
        </p>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-end">
        {selectedPresentation ? (
          <>
            <div className="sm:col-span-3">
              <label
                htmlFor={`line-packages-${index}`}
                className="block text-[10px] font-semibold uppercase text-stone-500"
              >
                Paquetes
              </label>
              <input
                id={`line-packages-${index}`}
                type="number"
                min="1"
                required
                value={line.packageQuantity}
                onChange={(e) =>
                  onUpdate({ packageQuantity: Number.parseInt(e.target.value) || 1 })
                }
                className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                data-testid={`input-line-packages-${index}`}
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor={`line-package-price-${index}`}
                className="block text-[10px] font-semibold uppercase text-stone-500"
              >
                Precio por paquete (Bs)
              </label>
              <input
                id={`line-package-price-${index}`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                value={line.packagePriceBs}
                onChange={(e) => onUpdate({ packagePriceBs: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                data-testid={`input-line-package-price-${index}`}
              />
            </div>
          </>
        ) : (
          <>
            <div className="sm:col-span-3">
              <label
                htmlFor={`line-qty-${index}`}
                className="block text-[10px] font-semibold uppercase text-stone-500"
              >
                Cantidad
              </label>
              <input
                id={`line-qty-${index}`}
                type="number"
                min="1"
                required
                value={line.quantity}
                onChange={(e) => onUpdate({ quantity: Number.parseInt(e.target.value) || 1 })}
                className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                data-testid={`input-line-qty-${index}`}
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor={`line-cost-${index}`}
                className="block text-[10px] font-semibold uppercase text-stone-500"
              >
                Costo (Bs)
              </label>
              <input
                id={`line-cost-${index}`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                value={line.unitCostBs}
                onChange={(e) => onUpdate({ unitCostBs: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
                data-testid={`input-line-cost-${index}`}
              />
            </div>
          </>
        )}

        <div className={selectedPresentation ? 'sm:col-span-6' : 'sm:col-span-6'}>
          <label
            htmlFor={`line-expiry-${index}`}
            className="block text-[10px] font-semibold uppercase text-stone-500"
          >
            Vence Lote
          </label>
          <input
            id={`line-expiry-${index}`}
            type="date"
            required
            value={line.expiryDate}
            onChange={(e) => onUpdate({ expiryDate: e.target.value })}
            className="min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs"
            data-testid={`input-line-expiry-${index}`}
          />
        </div>
      </div>

      {selectedPresentation && (
        <p className="text-[11px] font-medium text-emerald-800" data-testid={`line-package-summary-${index}`}>
          {pricing?.ok
            ? `Ingresan ${pricing.value.quantity} unidades · ${formatBs(pricing.value.unitCostCents)} por unidad · Total ${formatBs(pricing.value.lineTotalCents)}`
            : 'Ingresa la cantidad de paquetes y su precio para ver las unidades que ingresan.'}
        </p>
      )}
    </div>
  )
}

export function PurchaseModal({
  suppliers,
  products,
  presentations,
  form,
  formError,
  isSaving,
  totalCents,
  onChange,
  onAddLine,
  onRemoveLine,
  onUpdateLine,
  onClose,
  onSubmit,
}: PurchaseModalProps) {
  const supplierId = useId()
  const paymentTermId = useId()
  const dueDateId = useId()
  const initialPaidId = useId()
  const notesId = useId()

  const activeSuppliers = suppliers.filter((s) => s.active)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-xs overflow-y-auto"
      data-testid="purchase-modal"
    >
      <div className="my-8 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-xl font-bold text-stone-900">Registrar Compra de Mercadería</h2>
        <p className="mt-1 text-xs text-stone-500">
          Ingresa los lotes automáticamente con su costo y fecha de vencimiento
        </p>

        {formError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            {formError}
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={supplierId} className="block text-xs font-semibold uppercase text-stone-700">
                Proveedor *
              </label>
              <select
                id={supplierId}
                required
                value={form.supplierId}
                onChange={(e) => onChange({ ...form, supplierId: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                data-testid="select-purchase-supplier"
              >
                {activeSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={paymentTermId} className="block text-xs font-semibold uppercase text-stone-700">
                Condición de Pago *
              </label>
              <select
                id={paymentTermId}
                value={form.paymentTerm}
                onChange={(e) =>
                  onChange({
                    ...form,
                    paymentTerm: e.target.value as 'cash' | 'credit',
                  })
                }
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
                data-testid="select-purchase-term"
              >
                <option value="cash">Al Contado (Pago total inmediato)</option>
                <option value="credit">A Crédito (Pago diferido)</option>
              </select>
            </div>
          </div>

          {form.paymentTerm === 'credit' && (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-amber-200 bg-amber-50/50 p-3 sm:grid-cols-2">
              <div>
                <label htmlFor={dueDateId} className="block text-xs font-semibold uppercase text-amber-900">
                  Fecha de Vencimiento del Crédito *
                </label>
                <input
                  id={dueDateId}
                  type="date"
                  required
                  value={form.dueDate}
                  onChange={(e) => onChange({ ...form, dueDate: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-stone-900"
                  data-testid="input-purchase-due-date"
                />
              </div>

              <div>
                <label htmlFor={initialPaidId} className="block text-xs font-semibold uppercase text-amber-900">
                  Abono Inicial (Bs, puede ser 0)
                </label>
                <input
                  id={initialPaidId}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={form.initialPaidBs}
                  onChange={(e) => onChange({ ...form, initialPaidBs: e.target.value })}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-stone-900"
                  data-testid="input-purchase-initial-paid"
                />
              </div>
            </div>
          )}

          <div className="pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-stone-700">
                Productos de la Compra ({form.lines.length})
              </span>
              <button
                type="button"
                onClick={onAddLine}
                className="min-h-[44px] text-xs font-bold text-amber-700 hover:text-amber-800"
                data-testid="btn-add-line"
              >
                + Agregar Producto
              </button>
            </div>

            <div className="mt-2 space-y-3">
              {form.lines.map((line, idx) => (
                <PurchaseLineRow
                  key={idx}
                  line={line}
                  index={idx}
                  products={products}
                  presentations={presentations}
                  onUpdate={(updates) => onUpdateLine(idx, updates)}
                  onRemove={() => onRemoveLine(idx)}
                />
              ))}
            </div>
          </div>

          <div>
            <label htmlFor={notesId} className="block text-xs font-semibold uppercase text-stone-700">
              Notas de la compra (ej. Factura / Remisión)
            </label>
            <input
              id={notesId}
              type="text"
              value={form.notes}
              onChange={(e) => onChange({ ...form, notes: e.target.value })}
              placeholder="Ej. Factura 4521"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900"
              data-testid="input-purchase-notes"
            />
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-100 p-4 text-right">
            <span className="text-xs text-stone-600">Total Compra Calculado: </span>
            <span className="text-xl font-bold text-stone-900" data-testid="purchase-total-display">
              {formatBs(totalCents)}
            </span>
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
              className="min-h-[44px] rounded-xl bg-amber-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-700"
              data-testid="btn-submit-purchase"
            >
              {isSaving ? 'Guardando...' : 'Guardar Compra'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
