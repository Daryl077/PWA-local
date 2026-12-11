import type { Purchase, PurchaseLine, Supplier } from '../../../contracts/entities'
import type { ProductView } from '../../../contracts/services'
import { formatBs } from './format'

export type PurchasesTabProps = {
  purchases: Purchase[]
  suppliers: Supplier[]
  products: ProductView[]
  filterSupplierId: string
  onFilterChange: (supplierId: string) => void
  onOpenCreatePurchase: () => void
}

function PurchaseBadge({ isCredit, isFullyPaid }: { isCredit: boolean; isFullyPaid: boolean }) {
  if (!isCredit) {
    return (
      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
        Al Contado
      </span>
    )
  }
  if (isFullyPaid) {
    return (
      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
        Crédito Pagado
      </span>
    )
  }
  return (
    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      A Crédito
    </span>
  )
}

function PurchaseLinesList({
  lines,
  products,
}: {
  lines: PurchaseLine[]
  products: ProductView[]
}) {
  return (
    <div className="mt-3 border-t border-stone-100 pt-3">
      <div className="text-xs font-semibold text-stone-500 uppercase">
        Lotes y Productos ingresados:
      </div>
      <ul className="mt-1 space-y-1">
        {lines.map((l, idx) => {
          const prod = products.find((p) => p.id === l.productId)
          const lineLabel =
            l.packageQuantity !== undefined &&
            l.unitsPerPresentation !== undefined &&
            l.presentationName !== undefined
              ? `${l.packageQuantity} × ${l.presentationName} = ${l.quantity} unidades de ${prod?.name ?? l.productId}`
              : `${l.quantity}x ${prod?.name ?? l.productId}`
          return (
            <li key={idx} className="flex justify-between text-xs text-stone-700">
              <span>
                {lineLabel} · Vence: {l.expiryDate} (Lote:{' '}
                {l.lotId.slice(0, 8)}...)
              </span>
              <span className="font-medium">
                {formatBs(l.lineTotalCents)} ({formatBs(l.unitCostCents)} c/u)
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function PurchaseCard({
  purchase,
  supplier,
  products,
}: {
  purchase: Purchase
  supplier?: Supplier
  products: ProductView[]
}) {
  const isCredit = purchase.paymentTerm === 'credit'
  const balanceCents = purchase.totalCents - purchase.paidCents
  const isFullyPaid = balanceCents <= 0

  return (
    <div
      className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
      data-testid={`purchase-card-${purchase.id}`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-stone-900">
              {supplier?.name ?? 'Proveedor Desconocido'}
            </span>
            <PurchaseBadge isCredit={isCredit} isFullyPaid={isFullyPaid} />
          </div>
          <div className="mt-1 text-xs text-stone-500">
            Fecha: {purchase.createdAt.slice(0, 10)}
            {isCredit && purchase.dueDate && ` · Vence: ${purchase.dueDate}`}
            {purchase.notes && ` · Nota: ${purchase.notes}`}
          </div>
        </div>

        <div className="text-right">
          <div className="text-lg font-bold text-stone-900">
            {formatBs(purchase.totalCents)}
          </div>
          {isCredit && (
            <div className="text-xs">
              <span className="text-emerald-700">Pagado: {formatBs(purchase.paidCents)}</span>
              {!isFullyPaid && (
                <span className="ml-2 font-semibold text-red-600">
                  Saldo: {formatBs(balanceCents)}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <PurchaseLinesList lines={purchase.lines} products={products} />
    </div>
  )
}

export function PurchasesTab({
  purchases,
  suppliers,
  products,
  filterSupplierId,
  onFilterChange,
  onOpenCreatePurchase,
}: PurchasesTabProps) {
  const filtered = purchases.filter((p) => {
    if (filterSupplierId === 'all') return true
    return p.supplierId === filterSupplierId
  })

  return (
    <div data-testid="tab-purchases-content">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <label htmlFor="filter-supplier" className="text-xs font-semibold uppercase text-stone-600">
            Filtrar por proveedor:
          </label>
          <select
            id="filter-supplier"
            value={filterSupplierId}
            onChange={(e) => onFilterChange(e.target.value)}
            className="min-h-[44px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800"
            data-testid="filter-supplier-select"
          >
            <option value="all">Todos los proveedores</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={onOpenCreatePurchase}
          className="min-h-[44px] rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700"
          data-testid="btn-new-purchase"
        >
          + Nueva Compra
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-500">
          No hay compras registradas con los filtros actuales.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((purchase) => (
            <PurchaseCard
              key={purchase.id}
              purchase={purchase}
              supplier={suppliers.find((s) => s.id === purchase.supplierId)}
              products={products}
            />
          ))}
        </div>
      )}
    </div>
  )
}
