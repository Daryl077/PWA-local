import type { ProductView } from '../../../contracts/services'

type Props = {
  products: readonly ProductView[]
  showCosts: boolean
  canManage: boolean
  onEdit: (product: ProductView) => void
  onDelete: (product: ProductView) => void
}

const wholeNumber = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 })

function formatCents(cents: number): string {
  return `Bs ${wholeNumber.format(Math.trunc(cents / 100))},${String(cents % 100).padStart(2, '0')}`
}

export function ProductList({ products, showCosts, canManage, onEdit, onDelete }: Props) {
  if (products.length === 0) return null

  return (
    <ul className="mt-5 space-y-3">
      {products.map((product) => (
        <li key={product.id} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-stone-900">{product.name}</h2>
              <p className="mt-1 text-sm text-stone-600">Precio: {formatCents(product.priceCents)}</p>
              {showCosts && product.costCents !== null ? <p className="text-sm text-stone-600">Costo: {formatCents(product.costCents)}</p> : null}
              <p className="text-sm text-stone-600">Stock mínimo: {product.minStock}</p>
              {!product.active ? <p className="mt-1 text-sm font-medium text-stone-500">Inactivo</p> : null}
            </div>
            {canManage ? (
              <div className="flex gap-2">
                <button type="button" className="min-h-11 rounded-lg px-3 font-medium text-stone-700 hover:bg-stone-100" onClick={() => onEdit(product)}>Editar</button>
                <button type="button" className="min-h-11 rounded-lg px-3 font-medium text-red-700 hover:bg-red-50" onClick={() => onDelete(product)}>Eliminar</button>
              </div>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  )
}
