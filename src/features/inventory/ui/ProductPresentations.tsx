import { useCallback, useEffect, useState } from 'react'

import type { AppError, Cents, Id } from '../../../contracts/common'
import type { ProductPresentation } from '../../../contracts/entities'
import type { InventoryService } from '../../../contracts/services'
import { parseBsToCents } from '../../../shared/money'

type Service = Pick<InventoryService, 'listPresentations' | 'createPresentation' | 'updatePresentation'>

type Props = { productId: Id; productName: string; inventoryService: Service }

const inputClass = 'min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base'

function centsInput(cents: Cents): string {
  return `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, '0')}`
}

export function ProductPresentations({ productId, productName, inventoryService }: Props) {
  const [presentations, setPresentations] = useState<ProductPresentation[]>([])
  const [name, setName] = useState('')
  const [units, setUnits] = useState('12')
  const [price, setPrice] = useState('')
  const [editingId, setEditingId] = useState<Id | null>(null)
  const [error, setError] = useState<AppError | string | null>(null)

  const reload = useCallback(async () => {
    setPresentations(await inventoryService.listPresentations(productId))
  }, [inventoryService, productId])

  useEffect(() => {
    let active = true
    void inventoryService.listPresentations(productId).then((items) => {
      if (active) setPresentations(items)
    }).catch(() => {
      if (active) setError('No se pudieron cargar las presentaciones. Actualiza el inventario y vuelve a intentarlo.')
    })
    return () => { active = false }
  }, [inventoryService, productId])

  function startEditing(presentation: ProductPresentation) {
    setEditingId(presentation.id)
    setName(presentation.name)
    setUnits(String(presentation.unitsPerPresentation))
    setPrice(centsInput(presentation.priceCents))
    setError(null)
  }

  function resetForm() {
    setEditingId(null)
    setName('')
    setUnits('12')
    setPrice('')
    setError(null)
  }

  async function save() {
    const priceCents = parseBsToCents(price)
    if (priceCents === null) {
      setError('Escribe un precio válido en Bs, por ejemplo 150 o 150,50.')
      return
    }

    const result = editingId
      ? await inventoryService.updatePresentation({
          id: editingId, name, unitsPerPresentation: Number(units), priceCents,
        })
      : await inventoryService.createPresentation({
          productId, name, unitsPerPresentation: Number(units), priceCents,
        })
    if (!result.ok) {
      setError(result.error)
      return
    }
    resetForm()
    await reload()
  }

  async function deactivate(presentation: ProductPresentation) {
    const result = await inventoryService.updatePresentation({ id: presentation.id, active: false })
    if (!result.ok) {
      setError(result.error)
      return
    }
    await reload()
  }

  return (
    <section aria-label={`Presentaciones de ${productName}`} className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
      <h3 className="font-semibold text-stone-900">Presentaciones</h3>
      {presentations.length > 0 ? <ul className="mt-2 space-y-2">
        {presentations.map((presentation) => <li key={presentation.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3">
          <span>{presentation.name} · {presentation.unitsPerPresentation} unidades · Bs {centsInput(presentation.priceCents)}{!presentation.active ? ' · Desactivada' : ''}</span>
          <span className="flex gap-2">
            <button type="button" className="min-h-11 rounded-lg px-3 text-amber-800" onClick={() => startEditing(presentation)}>Editar</button>
            {presentation.active ? <button type="button" className="min-h-11 rounded-lg px-3 text-red-700" onClick={() => void deactivate(presentation)}>Desactivar</button> : null}
          </span>
        </li>)}
      </ul> : <p className="mt-2 text-sm text-stone-600">Todavía no hay presentaciones.</p>}

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium">Nombre
          <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder="Caja x12" />
        </label>
        <label className="text-sm font-medium">Unidades por presentación
          <input className={inputClass} type="number" min="2" step="1" value={units} onChange={(event) => setUnits(event.target.value)} />
        </label>
        <label className="text-sm font-medium">Precio (Bs)
          <input className={inputClass} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="150 o 150,50" />
        </label>
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{typeof error === 'string' ? error : `${error.what} ${error.why} ${error.how}`}</p> : null}
      <div className="mt-3 flex gap-2">
        {editingId ? <button type="button" className="min-h-11 rounded-lg border px-4" onClick={resetForm}>Cancelar</button> : null}
        <button type="button" className="min-h-11 rounded-lg bg-amber-600 px-4 font-medium text-white" onClick={() => void save()}>
          {editingId ? 'Guardar presentación' : 'Agregar presentación'}
        </button>
      </div>
    </section>
  )
}
