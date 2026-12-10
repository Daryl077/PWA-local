import { useState, type ChangeEvent, type FormEvent } from 'react'

import type { Category, Product, ProductImage } from '../../../contracts/entities'
import { parseBsToCents } from '../../../shared/money'
import { reduceProductImage } from '../domain/product-image'
import { categoryInputSchema, productInputSchema, type CategoryInput, type ProductInput } from '../domain/schemas'

export type ProductFormImageChange =
  | { type: 'keep' }
  | { type: 'remove' }
  | { type: 'replace'; dataBase64: string }

type FormValues = {
  name: string
  categoryId: string
  priceCents: string
  costCents: string
  minStock: string
  isFavorite: boolean
  active: boolean
}

type Props = {
  categories: readonly Category[]
  initialProduct?: Product | null
  initialImage?: ProductImage | null
  imageProcessor?: (file: File) => ReturnType<typeof reduceProductImage>
  onCreateCategory?: (input: CategoryInput) => Promise<Category>
  onSubmit: (input: ProductInput, imageChange: ProductFormImageChange) => Promise<void>
  onCancel: () => void
}

const fieldClasses = 'mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base'

function centsInput(cents: number): string {
  const whole = Math.floor(cents / 100)
  const fraction = cents % 100
  return fraction === 0 ? String(whole) : `${whole},${String(fraction).padStart(2, '0')}`
}

function createInitialValues(product: Product | null | undefined, categories: readonly Category[]): FormValues {
  if (product) {
    return {
      name: product.name, categoryId: product.categoryId, priceCents: centsInput(product.priceCents),
      costCents: centsInput(product.costCents), minStock: String(product.minStock),
      isFavorite: product.isFavorite, active: product.active,
    }
  }
  return { name: '', categoryId: categories[0]?.id ?? '', priceCents: '', costCents: '', minStock: '0', isFavorite: false, active: true }
}

function ProductFields({ values, categories, editing, onChange }: {
  values: FormValues
  categories: readonly Category[]
  editing: boolean
  onChange: (key: keyof FormValues, value: string | boolean) => void
}) {
  return <>
    <label className="block text-sm font-medium text-stone-800">Nombre
      <input className={fieldClasses} value={values.name} onChange={(event) => onChange('name', event.target.value)} />
    </label>
    <label className="block text-sm font-medium text-stone-800">Categoría
      <select className={fieldClasses} value={values.categoryId} onChange={(event) => onChange('categoryId', event.target.value)}>
        {categories.length === 0 ? <option value="">Selecciona o crea una categoría</option> : null}
        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
      </select>
    </label>
    <label className="block text-sm font-medium text-stone-800">Precio (Bs)
      <input className={fieldClasses} inputMode="decimal" value={values.priceCents} onChange={(event) => onChange('priceCents', event.target.value)} />
    </label>
    <label className="block text-sm font-medium text-stone-800">Costo (Bs)
      <input className={fieldClasses} inputMode="decimal" value={values.costCents} onChange={(event) => onChange('costCents', event.target.value)} />
    </label>
    <label className="block text-sm font-medium text-stone-800">Stock mínimo
      <input className={fieldClasses} type="number" min="0" step="1" value={values.minStock} onChange={(event) => onChange('minStock', event.target.value)} />
    </label>
    <label className="flex min-h-11 items-center gap-3 text-sm text-stone-800">
      <input type="checkbox" checked={values.isFavorite} onChange={(event) => onChange('isFavorite', event.target.checked)} /> Producto favorito
    </label>
    {editing ? <label className="flex min-h-11 items-center gap-3 text-sm text-stone-800">
      <input type="checkbox" checked={values.active} onChange={(event) => onChange('active', event.target.checked)} /> Producto activo
    </label> : null}
  </>
}

function CategoryCreationControls({ categories, editing, categoryForm, canCreateCategory, saving, onOpenCategoryForm, onCategoryChange, onSaveCategory }: {
  categories: readonly Category[]
  editing: boolean
  categoryForm: { open: boolean; name: string; expiryAlertDays: string; error: string | null }
  canCreateCategory: boolean
  saving: boolean
  onOpenCategoryForm: () => void
  onCategoryChange: (key: 'name' | 'expiryAlertDays', value: string) => void
  onSaveCategory: () => void
}) {
  return <>
    {categories.length === 0 ? <p className="text-sm text-stone-600">Crea una categoría para poder guardar el producto.</p> : null}
    {!editing && canCreateCategory ? <button type="button" className="min-h-11 rounded-lg border border-amber-700 px-4 font-medium text-amber-800" onClick={onOpenCategoryForm}>
      {categoryForm.open ? 'Cerrar categoría nueva' : 'Crear categoría'}
    </button> : null}
    {categoryForm.open && canCreateCategory ? <fieldset className="space-y-3 rounded-lg border border-stone-200 p-4">
      <legend className="px-1 text-sm font-semibold text-stone-800">Nueva categoría</legend>
      <label className="block text-sm font-medium text-stone-800">Nombre de la categoría
        <input className={fieldClasses} value={categoryForm.name} onChange={(event) => onCategoryChange('name', event.target.value)} />
      </label>
      <label className="block text-sm font-medium text-stone-800">Días de alerta
        <input className={fieldClasses} type="number" min="0" step="1" value={categoryForm.expiryAlertDays} onChange={(event) => onCategoryChange('expiryAlertDays', event.target.value)} />
      </label>
      {categoryForm.error ? <p role="alert" className="text-sm text-red-800">{categoryForm.error}</p> : null}
      <button type="button" className="min-h-11 rounded-lg bg-stone-800 px-4 font-medium text-white" onClick={onSaveCategory} disabled={saving}>Guardar categoría</button>
    </fieldset> : null}
  </>
}

function ProductFormView({ values, categories, editing, error, saving, imageBase64, categoryForm, canCreateCategory, onImageChange, onRemoveImage, onChange, onOpenCategoryForm, onCategoryChange, onSaveCategory, onCancel, onSubmit }: {
  values: FormValues
  categories: readonly Category[]
  editing: boolean
  error: string | null
  saving: boolean
  imageBase64: string | null
  categoryForm: { open: boolean; name: string; expiryAlertDays: string; error: string | null }
  canCreateCategory: boolean
  onImageChange: (event: ChangeEvent<HTMLInputElement>) => void
  onRemoveImage: () => void
  onChange: (key: keyof FormValues, value: string | boolean) => void
  onOpenCategoryForm: () => void
  onCategoryChange: (key: 'name' | 'expiryAlertDays', value: string) => void
  onSaveCategory: () => void
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return <section className="mt-5 rounded-2xl bg-white p-5 shadow-sm">
    <h2 className="text-lg font-semibold text-stone-900">{editing ? 'Editar producto' : 'Nuevo producto'}</h2>
    <form className="mt-4 space-y-4" onSubmit={onSubmit} noValidate>
      <ProductFields values={values} categories={categories} editing={editing} onChange={onChange} />
      <CategoryCreationControls categories={categories} editing={editing} categoryForm={categoryForm}
        canCreateCategory={canCreateCategory} saving={saving} onOpenCategoryForm={onOpenCategoryForm}
        onCategoryChange={onCategoryChange} onSaveCategory={onSaveCategory} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-stone-800">Imagen del producto</legend>
        <label className="block text-sm text-stone-700">Elegir imagen
          <input className={`${fieldClasses} file:mr-3 file:min-h-10 file:border-0 file:bg-stone-100 file:px-3`} type="file" accept="image/*" onChange={onImageChange} disabled={saving} />
        </label>
        {imageBase64 ? <img className="aspect-[4/3] w-40 rounded-lg object-cover" alt="Vista previa del producto" src={`data:image/jpeg;base64,${imageBase64}`} /> : <p className="text-sm text-stone-500">Todavía no hay imagen.</p>}
        {imageBase64 ? <button type="button" className="min-h-11 rounded-lg border border-stone-300 px-4 font-medium" onClick={onRemoveImage} disabled={saving}>Quitar imagen</button> : null}
      </fieldset>
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      <div className="flex gap-3">
        <button type="button" className="min-h-11 flex-1 rounded-lg border border-stone-300 px-4 font-medium" onClick={onCancel} disabled={saving}>Cancelar</button>
        <button type="submit" className="min-h-11 flex-1 rounded-lg bg-amber-600 px-4 font-medium text-white disabled:opacity-60" disabled={saving || categories.length === 0}>{saving ? 'Guardando…' : 'Guardar producto'}</button>
      </div>
    </form>
  </section>
}

export function ProductForm({ categories, initialProduct, initialImage, imageProcessor = reduceProductImage, onCreateCategory, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState(() => createInitialValues(initialProduct, categories))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [imageBase64, setImageBase64] = useState<string | null>(initialImage?.dataBase64 ?? null)
  const [imageChange, setImageChange] = useState<ProductFormImageChange>({ type: 'keep' })
  const [processingImage, setProcessingImage] = useState(false)
  const [categoryForm, setCategoryForm] = useState({ open: false, name: '', expiryAlertDays: '30', error: null as string | null })
  const editing = initialProduct !== null && initialProduct !== undefined

  function changeValue(key: keyof FormValues, value: string | boolean) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  async function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setError(null)
    setProcessingImage(true)
    try {
      const result = await imageProcessor(file)
      if (!result.ok) {
        setError(`${result.error.what} ${result.error.why} ${result.error.how}`)
        return
      }
      setImageBase64(result.value.dataBase64)
      setImageChange({ type: 'replace', dataBase64: result.value.dataBase64 })
    } catch {
      setError('No se pudo procesar la imagen. El navegador no pudo reducir o leer la foto. Elige otra imagen y vuelve a intentarlo.')
    } finally {
      setProcessingImage(false)
    }
  }

  function removeImage() {
    setImageBase64(null)
    setImageChange({ type: 'remove' })
  }

  async function saveCategory() {
    if (!onCreateCategory) return
    const parsed = categoryInputSchema.safeParse({
      name: categoryForm.name,
      expiryAlertDays: Number(categoryForm.expiryAlertDays),
    })
    if (!parsed.success) {
      setCategoryForm((current) => ({ ...current, error: parsed.error.issues[0]?.message ?? 'Revisa los datos de la categoría.' }))
      return
    }
    try {
      const category = await onCreateCategory(parsed.data)
      changeValue('categoryId', category.id)
      setCategoryForm({ open: false, name: '', expiryAlertDays: '30', error: null })
    } catch (cause) {
      setCategoryForm((current) => ({ ...current, error: cause instanceof Error ? cause.message : 'No se pudo crear la categoría. Revisa los datos y vuelve a intentar.' }))
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const priceCents = parseBsToCents(values.priceCents)
    const costCents = parseBsToCents(values.costCents)
    if (priceCents === null || costCents === null) {
      setError('El precio y el costo deben ser montos válidos en Bs. Escribe valores como 14 o 14,50.')
      return
    }
    const parsed = productInputSchema.safeParse({
      ...values,
      priceCents,
      costCents,
      minStock: values.minStock.trim() === '' ? Number.NaN : Number(values.minStock),
    })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los datos del producto y vuelve a intentar.')
      return
    }
    setError(null)
    setSaving(true)
    try {
      await onSubmit(parsed.data, imageChange)
    } catch {
      // El mensaje del servicio se muestra en la pantalla.
    } finally {
      setSaving(false)
    }
  }

  return <ProductFormView values={values} categories={categories} editing={editing} error={error} categoryForm={categoryForm}
    canCreateCategory={Boolean(onCreateCategory)}
    saving={saving || processingImage} imageBase64={imageBase64} onImageChange={(event) => { void handleImageChange(event) }}
    onRemoveImage={removeImage} onChange={changeValue} onOpenCategoryForm={() => setCategoryForm((current) => ({ ...current, open: !current.open }))}
    onCategoryChange={(key, value) => setCategoryForm((current) => ({ ...current, [key]: value, error: null }))}
    onSaveCategory={() => { void saveCategory() }} onCancel={onCancel} onSubmit={(event) => { void handleSubmit(event) }} />
}
