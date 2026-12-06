import { useId } from 'react'
import type { Supplier } from '../../../contracts/entities'

export type SupplierFormState = {
  name: string
  phone: string
  orderChannel: string
  notes: string
  active: boolean
}

export type SupplierModalProps = {
  editingSupplier: Supplier | null
  form: SupplierFormState
  formError: string | null
  onChange: (updated: SupplierFormState) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
}

export function SupplierModal({
  editingSupplier,
  form,
  formError,
  onChange,
  onClose,
  onSubmit,
}: SupplierModalProps) {
  const nameId = useId()
  const phoneId = useId()
  const channelId = useId()
  const notesId = useId()
  const activeId = useId()

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4 backdrop-blur-xs"
      data-testid="supplier-modal"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-xl font-bold text-stone-900">
          {editingSupplier ? 'Editar Proveedor' : 'Nuevo Proveedor'}
        </h2>
        <p className="mt-1 text-xs text-stone-500">
          Directorio de proveedores y canales habituales de pedido
        </p>

        {formError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            {formError}
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <div>
            <label htmlFor={nameId} className="block text-xs font-semibold uppercase text-stone-700">
              Nombre de la empresa o distribuidor *
            </label>
            <input
              id={nameId}
              type="text"
              required
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
              placeholder="Ej. Cervecería Boliviana Nacional"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              data-testid="input-supplier-name"
            />
          </div>

          <div>
            <label htmlFor={phoneId} className="block text-xs font-semibold uppercase text-stone-700">
              Teléfono o WhatsApp de contacto *
            </label>
            <input
              id={phoneId}
              type="text"
              required
              value={form.phone}
              onChange={(e) => onChange({ ...form, phone: e.target.value })}
              placeholder="Ej. 71234567"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              data-testid="input-supplier-phone"
            />
          </div>

          <div>
            <label htmlFor={channelId} className="block text-xs font-semibold uppercase text-stone-700">
              Canal de pedido *
            </label>
            <input
              id={channelId}
              type="text"
              required
              value={form.orderChannel}
              onChange={(e) => onChange({ ...form, orderChannel: e.target.value })}
              placeholder="Ej. WhatsApp, Preventista, Teléfono"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              data-testid="input-supplier-channel"
            />
          </div>

          <div>
            <label htmlFor={notesId} className="block text-xs font-semibold uppercase text-stone-700">
              Notas adicionales
            </label>
            <input
              id={notesId}
              type="text"
              value={form.notes}
              onChange={(e) => onChange({ ...form, notes: e.target.value })}
              placeholder="Ej. Llega los martes por la tarde"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
              data-testid="input-supplier-notes"
            />
          </div>

          {editingSupplier && (
            <div className="flex items-center gap-2 pt-1">
              <input
                id={activeId}
                type="checkbox"
                checked={form.active}
                onChange={(e) => onChange({ ...form, active: e.target.checked })}
                className="h-5 w-5 rounded border-stone-300 text-stone-900"
                data-testid="checkbox-supplier-active"
              />
              <label htmlFor={activeId} className="text-sm font-medium text-stone-800">
                Proveedor activo para compras
              </label>
            </div>
          )}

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
              className="min-h-[44px] rounded-xl bg-amber-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-700"
              data-testid="btn-submit-supplier"
            >
              Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
