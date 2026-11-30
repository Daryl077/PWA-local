import { useState, type FormEvent } from 'react'

import type { Category, Product } from '../../../contracts/entities'
import { productInputSchema, type ProductInput } from '../domain/schemas'

type Props = {
  categories: readonly Category[]
  initialProduct?: Product | null
  onSubmit: (input: ProductInput) => Promise<void>
  onCancel: () => void
}

const fieldClasses = 'mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base'

type FieldsProps = {
  categories: readonly Category[]
  initialProduct?: Product | null
  name: string
  categoryId: string
  priceCents: string
  costCents: string
  minStock: string
  isFavorite: boolean
  active: boolean
  setName: (value: string) => void
  setCategoryId: (value: string) => void
  setPriceCents: (value: string) => void
  setCostCents: (value: string) => void
  setMinStock: (value: string) => void
  setIsFavorite: (value: boolean) => void
  setActive: (value: boolean) => void
}

function ProductFields(props: FieldsProps) {
  return (
    <>
      <label className="block text-sm font-medium text-stone-800">Nombre
        <input className={fieldClasses} value={props.name} onChange={(event) => props.setName(event.target.value)} />
      </label>
      <label className="block text-sm font-medium text-stone-800">Categoría
        <select className={fieldClasses} value={props.categoryId} onChange={(event) => props.setCategoryId(event.target.value)}>
          {props.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium text-stone-800">Precio (centavos de Bs)
        <input className={fieldClasses} type="number" min="0" step="1" value={props.priceCents} onChange={(event) => props.setPriceCents(event.target.value)} />
      </label>
      <label className="block text-sm font-medium text-stone-800">Costo (centavos de Bs)
        <input className={fieldClasses} type="number" min="0" step="1" value={props.costCents} onChange={(event) => props.setCostCents(event.target.value)} />
      </label>
      <label className="block text-sm font-medium text-stone-800">Stock mínimo
        <input className={fieldClasses} type="number" min="0" step="1" value={props.minStock} onChange={(event) => props.setMinStock(event.target.value)} />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm text-stone-800">
        <input type="checkbox" checked={props.isFavorite} onChange={(event) => props.setIsFavorite(event.target.checked)} /> Producto favorito
      </label>
      {props.initialProduct ? <label className="flex min-h-11 items-center gap-3 text-sm text-stone-800">
        <input type="checkbox" checked={props.active} onChange={(event) => props.setActive(event.target.checked)} /> Producto activo
      </label> : null}
    </>
  )
}

export function ProductForm({ categories, initialProduct, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initialProduct?.name ?? '')
  const [categoryId, setCategoryId] = useState(initialProduct?.categoryId ?? categories[0]?.id ?? '')
  const [priceCents, setPriceCents] = useState(String(initialProduct?.priceCents ?? ''))
  const [costCents, setCostCents] = useState(String(initialProduct?.costCents ?? ''))
  const [minStock, setMinStock] = useState(String(initialProduct?.minStock ?? 0))
  const [isFavorite, setIsFavorite] = useState(initialProduct?.isFavorite ?? false)
  const [active, setActive] = useState(initialProduct?.active ?? true)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const parsed = productInputSchema.safeParse({
      name, categoryId, priceCents: Number(priceCents), costCents: Number(costCents),
      minStock: Number(minStock), isFavorite, active,
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos del producto y vuelve a intentar.')
      return
    }
    setIsSaving(true)
    try {
      await onSubmit(parsed.data)
    } catch {
      // El mensaje del servicio se muestra en la pantalla.
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-stone-900">{initialProduct ? 'Editar producto' : 'Nuevo producto'}</h2>
      <form className="mt-4 space-y-4" onSubmit={handleSubmit} noValidate>
        <ProductFields categories={categories} initialProduct={initialProduct} name={name} categoryId={categoryId}
          priceCents={priceCents} costCents={costCents} minStock={minStock} isFavorite={isFavorite} active={active}
          setName={setName} setCategoryId={setCategoryId} setPriceCents={setPriceCents} setCostCents={setCostCents}
          setMinStock={setMinStock} setIsFavorite={setIsFavorite} setActive={setActive} />
        {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
        <div className="flex gap-3">
          <button type="button" className="min-h-11 flex-1 rounded-lg border border-stone-300 px-4 font-medium" onClick={onCancel} disabled={isSaving}>Cancelar</button>
          <button type="submit" className="min-h-11 flex-1 rounded-lg bg-amber-600 px-4 font-medium text-white disabled:opacity-60" disabled={isSaving || categories.length === 0}>{isSaving ? 'Guardando…' : 'Guardar producto'}</button>
        </div>
      </form>
    </section>
  )
}
