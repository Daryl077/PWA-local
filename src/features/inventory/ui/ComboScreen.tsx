import { useCallback, useEffect, useMemo, useState } from 'react'

import type { AppError, Cents, Id, IsoDate } from '../../../contracts/common'
import type { Combo, ComboComponent } from '../../../contracts/entities'
import type { AuthService, InventoryService, ProductView } from '../../../contracts/services'
import { formatCents, parseBsToCents } from '../../../shared/money'
import { ConfirmationDialog } from '../../../shared/confirmation-dialog'

type Service = Pick<
  InventoryService,
  'listProducts' | 'listCombos' | 'createCombo' | 'updateCombo' | 'deleteCombo' | 'getComboAvailability'
>
type ComponentDraft = { productId: Id; quantity: string }
type Props = { inventoryService: Service; auth: Pick<AuthService, 'can'>; today: IsoDate }

const inputClass = 'mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base'

function priceInput(cents: Cents): string {
  return `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, '0')}`
}

function normalPrice(components: readonly ComponentDraft[], productsById: Map<Id, ProductView>): Cents {
  return components.reduce((total, component) => {
    const product = productsById.get(component.productId)
    const quantity = Number(component.quantity)
    if (!product || !Number.isSafeInteger(quantity) || quantity < 1) return total
    return total + product.priceCents * quantity
  }, 0)
}

function componentName(component: ComboComponent, productsById: Map<Id, ProductView>): string {
  return productsById.get(component.productId)?.name ?? component.productId
}

export function ComboScreen({ inventoryService, auth, today }: Props) {
  const [products, setProducts] = useState<ProductView[]>([])
  const [combos, setCombos] = useState<Combo[]>([])
  const [availabilityById, setAvailabilityById] = useState<Map<Id, number>>(new Map())
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<AppError | string | null>(null)
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [components, setComponents] = useState<ComponentDraft[]>([{ productId: '', quantity: '1' }])
  const [active, setActive] = useState(true)
  const [editingId, setEditingId] = useState<Id | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Combo | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const canManage = auth.can('manage_products')
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])
  const currentNormalPrice = normalPrice(components, productsById)

  const reload = useCallback(async () => {
    const [nextProducts, nextCombos] = await Promise.all([
      inventoryService.listProducts(), inventoryService.listCombos(),
    ])
    setProducts(nextProducts)
    setCombos(nextCombos)
    const availability = await Promise.all(nextCombos.map((combo) => inventoryService.getComboAvailability(combo.id, today)))
    setAvailabilityById(new Map(availability.flatMap((result) => result.ok
      ? [[result.value.comboId, result.value.availableQuantity] as const]
      : [])))
  }, [inventoryService, today])

  useEffect(() => {
    let active = true
    void Promise.all([inventoryService.listProducts(), inventoryService.listCombos()]).then(async ([nextProducts, nextCombos]) => {
      const availability = await Promise.all(nextCombos.map((combo) => inventoryService.getComboAvailability(combo.id, today)))
      if (active) {
        setProducts(nextProducts)
        setCombos(nextCombos)
        setAvailabilityById(new Map(availability.flatMap((result) => result.ok
          ? [[result.value.comboId, result.value.availableQuantity] as const]
          : [])))
      }
    }).catch(() => {
      if (active) setError('No se pudieron cargar los combos. Actualiza Inventario y vuelve a intentarlo.')
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => { active = false }
  }, [inventoryService, today])

  function resetForm() {
    setEditingId(null)
    setName('')
    setPrice('')
    setActive(true)
    setComponents([{ productId: '', quantity: '1' }])
    setError(null)
  }

  function startEditing(combo: Combo) {
    setEditingId(combo.id)
    setName(combo.name)
    setPrice(priceInput(combo.priceCents))
    setActive(combo.active)
    setComponents(combo.components.map((component) => ({
      productId: component.productId, quantity: String(component.quantity),
    })))
    setError(null)
  }

  function updateComponent(index: number, change: Partial<ComponentDraft>) {
    setComponents((current) => current.map((component, itemIndex) =>
      itemIndex === index ? { ...component, ...change } : component,
    ))
  }

  async function saveCombo() {
    const priceCents = parseBsToCents(price)
    if (priceCents === null) {
      setError('Escribe un precio válido en Bs, por ejemplo 90 o 90,50.')
      return
    }
    const comboComponents = components.map((component) => ({
      productId: component.productId,
      quantity: Number(component.quantity),
    }))
    const result = editingId
      ? await inventoryService.updateCombo({ id: editingId, name, priceCents, components: comboComponents, active })
      : await inventoryService.createCombo({ name, priceCents, components: comboComponents })
    if (!result.ok) {
      setError(result.error)
      return
    }
    resetForm()
    await reload()
  }

  async function toggleComboActive(combo: Combo) {
    setError(null)
    const result = await inventoryService.updateCombo({ id: combo.id, active: !combo.active })
    if (!result.ok) {
      setError(result.error)
      return
    }
    if (editingId === combo.id) setActive(result.value.active)
    await reload()
  }

  async function confirmDeleteCombo() {
    if (!pendingDelete) return
    const target = pendingDelete
    setIsDeleting(true)
    setError(null)
    try {
      const result = await inventoryService.deleteCombo(target.id)
      setPendingDelete(null)
      if (!result.ok) {
        setError(result.error)
        return
      }
      if (editingId === target.id) resetForm()
      await reload()
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <section aria-labelledby="combos-title" className="mx-auto w-full max-w-3xl space-y-4">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-700">Inventario</p>
        <h1 id="combos-title" className="mt-1 text-2xl font-semibold text-stone-900">Combos</h1>
        <p className="mt-2 text-stone-600">Agrupa productos con un precio propio.</p>
      </header>
      {!canManage ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">Solo el Dueño puede gestionar combos.</p> : null}
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{typeof error === 'string' ? error : `${error.what} ${error.why} ${error.how}`}</p> : null}
      {isLoading ? <p role="status">Cargando combos…</p> : null}
      {!isLoading && combos.length === 0 ? <p className="text-stone-600">Todavía no hay combos.</p> : null}
      {canManage ? <ComboList
        combos={combos}
        productsById={productsById}
        availabilityById={availabilityById}
        onEdit={startEditing}
        onToggleActive={(combo) => void toggleComboActive(combo)}
        onDelete={setPendingDelete}
      /> : null}

      {canManage ? <ComboEditor
        editing={editingId !== null}
        name={name}
        price={price}
        active={active}
        components={components}
        products={products}
        normalPriceCents={currentNormalPrice}
        onNameChange={setName}
        onPriceChange={setPrice}
        onActiveChange={setActive}
        onComponentChange={updateComponent}
        onComponentsChange={setComponents}
        onCancel={resetForm}
        onSave={() => void saveCombo()}
      /> : null}
      {pendingDelete ? (
        <ConfirmationDialog
          title={`¿Eliminar el combo ${pendingDelete.name}?`}
          confirmLabel="Eliminar combo"
          cancelLabel="Cancelar"
          confirmDisabled={isDeleting}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void confirmDeleteCombo()}
        >
          <p>Si el combo nunca se vendió, se borrará de la lista.</p>
        </ConfirmationDialog>
      ) : null}
    </section>
  )
}

type ComboListProps = {
  combos: Combo[]
  productsById: Map<Id, ProductView>
  availabilityById: Map<Id, number>
  onEdit: (combo: Combo) => void
  onToggleActive: (combo: Combo) => void
  onDelete: (combo: Combo) => void
}

function ComboList({ combos, productsById, availabilityById, onEdit, onToggleActive, onDelete }: ComboListProps) {
  return <ul className="space-y-3">
    {combos.map((combo) => {
      const sum = combo.components.reduce((total, component) =>
        total + (productsById.get(component.productId)?.priceCents ?? 0) * component.quantity, 0)
      return <li key={combo.id}>
        <section aria-label={combo.name} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-stone-900">{combo.name}</h2>
              <p className="mt-1 text-sm text-stone-600">{combo.components.map((component) => `${componentName(component, productsById)} × ${component.quantity}`).join(' · ')}</p>
              <p className="text-sm text-stone-600">Precio normal: {formatCents(sum)}</p>
              <p className="text-sm text-stone-600">Descuento: {formatCents(sum - combo.priceCents)}</p>
              <p className="font-medium">Precio: {formatCents(combo.priceCents)}</p>
              <p className="text-sm text-stone-600">Disponibles: {availabilityById.get(combo.id) ?? 0}</p>
              {!combo.active ? <p className="text-sm text-stone-500">Inactivo</p> : null}
            </div>
            <span className="flex flex-wrap gap-2">
              <button type="button" className="min-h-11 rounded-lg px-3 text-amber-800" onClick={() => onEdit(combo)}>Editar combo</button>
              <button type="button" className="min-h-11 rounded-lg px-3 text-stone-700" onClick={() => onToggleActive(combo)}>
                {combo.active ? 'Desactivar combo' : 'Activar combo'}
              </button>
              <button type="button" className="min-h-11 rounded-lg px-3 text-red-700" onClick={() => onDelete(combo)}>Eliminar combo</button>
            </span>
          </div>
        </section>
      </li>
    })}
  </ul>
}

type ComboEditorProps = {
  editing: boolean
  name: string
  price: string
  active: boolean
  components: ComponentDraft[]
  products: ProductView[]
  normalPriceCents: Cents
  onNameChange: (name: string) => void
  onPriceChange: (price: string) => void
  onActiveChange: (active: boolean) => void
  onComponentChange: (index: number, change: Partial<ComponentDraft>) => void
  onComponentsChange: (update: (current: ComponentDraft[]) => ComponentDraft[]) => void
  onCancel: () => void
  onSave: () => void
}

function ComboEditor({
  editing, name, price, active, components, products, normalPriceCents,
  onNameChange, onPriceChange, onActiveChange, onComponentChange, onComponentsChange, onCancel, onSave,
}: ComboEditorProps) {
  return <section className="rounded-2xl border border-stone-200 bg-white p-4">
    <h2 className="text-lg font-semibold">{editing ? 'Editar combo' : 'Nuevo combo'}</h2>
    <div className="mt-3 space-y-3">
      <label className="block text-sm font-medium">Nombre del combo
        <input className={inputClass} value={name} onChange={(event) => onNameChange(event.target.value)} />
      </label>
      {components.map((component, index) => <div key={index} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
        <label className="block text-sm font-medium">Producto del componente {index + 1}
          <select className={inputClass} value={component.productId} onChange={(event) => onComponentChange(index, { productId: event.target.value })}>
            <option value="">Elige un producto</option>
            {products.map((product) => <option key={product.id} value={product.id}>{product.name}{!product.active ? ' (inactivo)' : ''}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Cantidad del componente {index + 1}
          <input className={inputClass} type="number" min="1" step="1" value={component.quantity} onChange={(event) => onComponentChange(index, { quantity: event.target.value })} />
        </label>
        {components.length > 1 ? <button type="button" className="mt-6 min-h-11 rounded-lg px-3 text-red-700" onClick={() => onComponentsChange((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Quitar</button> : null}
      </div>)}
      <button type="button" className="min-h-11 rounded-lg border border-stone-300 px-4" onClick={() => onComponentsChange((current) => [...current, { productId: '', quantity: '1' }])}>Agregar producto</button>
      <p className="text-sm text-stone-600">Precio normal: {formatCents(normalPriceCents)}</p>
      <label className="block text-sm font-medium">Precio del combo (Bs)
        <input className={inputClass} inputMode="decimal" value={price} onChange={(event) => onPriceChange(event.target.value)} placeholder="90 o 90,50" />
      </label>
      <p className="text-sm text-stone-600">Descuento: {formatCents(normalPriceCents - (parseBsToCents(price) ?? 0))}</p>
      {editing ? (
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-stone-800">
          <input
            type="checkbox"
            className="h-5 w-5 accent-amber-600"
            checked={active}
            onChange={(event) => onActiveChange(event.target.checked)}
          />
          Combo activo
        </label>
      ) : null}
      <div className="flex gap-2">
        {editing ? <button type="button" className="min-h-11 rounded-lg border px-4" onClick={onCancel}>Cancelar</button> : null}
        <button type="button" className="min-h-11 rounded-lg bg-amber-600 px-4 font-medium text-white" onClick={onSave}>Guardar combo</button>
      </div>
    </div>
  </section>
}
