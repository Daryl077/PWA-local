import type { Supplier } from '../../../contracts/entities'

export type SuppliersTabProps = {
  suppliers: Supplier[]
  onOpenCreate: () => void
  onOpenEdit: (supplier: Supplier) => void
}

function SupplierCard({
  supplier,
  onEdit,
}: {
  supplier: Supplier
  onEdit: () => void
}) {
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
      data-testid={`supplier-card-${supplier.id}`}
    >
      <div>
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-stone-900">{supplier.name}</h3>
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              supplier.active
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-stone-200 text-stone-600'
            }`}
          >
            {supplier.active ? 'Activo' : 'Inactivo'}
          </span>
        </div>
        <div className="mt-1 text-xs text-stone-600">
          📞 {supplier.phone} · Canal: {supplier.orderChannel}
          {supplier.notes && ` · ${supplier.notes}`}
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center">
        <button
          type="button"
          onClick={onEdit}
          className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
          data-testid={`btn-edit-supplier-${supplier.id}`}
        >
          Editar
        </button>
      </div>
    </div>
  )
}

export function SuppliersTab({ suppliers, onOpenCreate, onOpenEdit }: SuppliersTabProps) {
  return (
    <div data-testid="tab-suppliers-content">
      <div className="mb-4 flex justify-end">
        <button
          type="button"
          onClick={onOpenCreate}
          className="min-h-[44px] rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700"
          data-testid="btn-new-supplier"
        >
          + Nuevo Proveedor
        </button>
      </div>

      {suppliers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          No hay proveedores registrados aún.
        </div>
      ) : (
        <div className="space-y-3">
          {suppliers.map((supplier) => (
            <SupplierCard
              key={supplier.id}
              supplier={supplier}
              onEdit={() => onOpenEdit(supplier)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
