import { useEffect, useState, type FormEvent } from 'react'

import type { AppError, Id, IsoDate, Result } from '../../../contracts/common'
import type { Lot, WasteReason } from '../../../contracts/entities'
import type {
  Action,
  AuthService,
  ExpiringLot,
  InventoryService,
  LotView,
  ProductView,
} from '../../../contracts/services'
import { parseBsToCents } from '../../../shared/money'
import { LotForm, type NewLotInput } from './LotForm'
import { LotList } from './LotList'

// El contrato vigente usa estos nombres (docs/CONTRATOS.md).
const RECEIVE_LOT: Action = 'receive_lot'
const REGISTER_WASTE: Action = 'register_waste'
const ADJUST_STOCK: Action = 'adjust_stock'
const VIEW_COSTS: Action = 'view_costs'
const EDIT_LOTS: Action = 'edit_lots'

export type LotScreenInventory = Pick<
  InventoryService,
  'getStock' | 'listExpiringLots' | 'receiveLot' | 'registerWaste' | 'adjustStock' |
  'editLot' | 'getLotPresentationComboSoldUnits'
>

export type LotScreenProps = {
  inventoryService: LotScreenInventory
  auth: Pick<AuthService, 'can' | 'currentUser'>
  products: ProductView[]
  today: IsoDate
  loadLots: (productId: Id) => Promise<LotView[]>
}

type ActionSelection = { mode: 'waste' | 'adjust'; lot: LotView }
type EditLotSelection = { lot: LotView; soldUnits: number }

type LotScreenBodyProps = {
  availableProducts: ProductView[]
  selectedProductId: Id
  selectedProduct: ProductView | undefined
  stock: number | null
  lots: LotView[] | null
  expiringLotIds: ReadonlySet<Id>
  isLoading: boolean
  loadError: AppError | null
  canReceive: boolean
  canWaste: boolean
  canAdjust: boolean
  canEdit: boolean
  canViewCosts: boolean
  action: ActionSelection | null
  actionError: AppError | null
  editLot: EditLotSelection | null
  editLotError: AppError | null
  today: IsoDate
  onProductChange: (productId: Id) => void
  onReceive: (input: NewLotInput) => Promise<Result<Lot>>
  onWaste: (lot: LotView, quantity: number, reason: WasteReason) => void
  onAdjust: (lot: LotView, delta: number, reason: string) => void
  onSelectAction: (selection: ActionSelection | null) => void
  onClearActionError: () => void
  onEditLot: (lot: LotView) => void
  onSaveLot: (lot: LotView, input: { unitCostCents: number; expiryDate: IsoDate }) => Promise<Result<Lot>>
  onCancelEdit: () => void
}

const selectClasses =
  'mt-1 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base ' +
  'focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600'

const dateFormatter = new Intl.DateTimeFormat('es-BO', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/La_Paz',
})

export function LotScreen({ inventoryService, auth, products, today, loadLots }: LotScreenProps) {
  const availableProducts = products.filter((product) => product.active)
  const [chosenProductId, setChosenProductId] = useState<Id | null>(null)
  const selectedProductId = chosenProductId ?? availableProducts[0]?.id ?? ''
  const [stock, setStock] = useState<number | null>(null)
  const [lots, setLots] = useState<LotView[] | null>(null)
  const [expiringLotIds, setExpiringLotIds] = useState<ReadonlySet<Id>>(new Set())
  const [loadError, setLoadError] = useState<AppError | null>(null)
  const [action, setAction] = useState<ActionSelection | null>(null)
  const [actionError, setActionError] = useState<AppError | null>(null)
  const [editLot, setEditLot] = useState<EditLotSelection | null>(null)
  const [editLotError, setEditLotError] = useState<AppError | null>(null)

  const selectedProduct = availableProducts.find((product) => product.id === selectedProductId)
  const viewerRole = auth.currentUser()?.role
  const visibleLoadError = viewerRole
    ? loadError
    : notAuthenticatedError('No se pudo cargar el inventario.')
  const isLoading = isInventoryLoading(selectedProduct, stock, lots, visibleLoadError)

  useEffect(() => {
    if (!selectedProductId || !viewerRole) return

    let active = true

    void (async () => {
      try {
        const [nextStock, expiringLots, productLots] = await Promise.all([
          inventoryService.getStock(selectedProductId, today),
          inventoryService.listExpiringLots(today, viewerRole),
          loadLots(selectedProductId),
        ])

        if (!active) return

        setStock(nextStock)
        setLots(productLots)
        setExpiringLotIds(expiringIdsFor(expiringLots, selectedProductId))
      } catch {
        if (active) setLoadError(loadInventoryError())
      }
    })()

    return () => {
      active = false
    }
  }, [inventoryService, loadLots, selectedProductId, today, viewerRole])

  function handleProductChange(productId: Id) {
    setChosenProductId(productId)
    setStock(null)
    setLots(null)
    setExpiringLotIds(new Set())
    setLoadError(null)
    setAction(null)
    setActionError(null)
    setEditLot(null)
    setEditLotError(null)
  }

  async function refreshSummary(productId: Id): Promise<void> {
    if (!viewerRole) return

    try {
      const [nextStock, expiringLots] = await Promise.all([
        inventoryService.getStock(productId, today),
        inventoryService.listExpiringLots(today, viewerRole),
      ])

      if (productId !== selectedProductId) return

      setStock(nextStock)
      setExpiringLotIds(expiringIdsFor(expiringLots, productId))
    } catch {
      setLoadError(loadInventoryError())
    }
  }

  async function handleReceive(input: NewLotInput): Promise<Result<Lot>> {
    const userId = auth.currentUser()?.id
    if (!userId) return { ok: false, error: notAuthenticatedError() }

    try {
      const result = await inventoryService.receiveLot({ ...input, userId })
      if (!result.ok) return result

      if (input.productId === selectedProductId) {
        setLots((current) => [result.value, ...(current ?? [])])
      }
      await refreshSummary(input.productId)

      return result
    } catch {
      return { ok: false, error: saveMovementError() }
    }
  }

  async function handleWaste(lot: LotView, quantity: number, reason: WasteReason): Promise<void> {
    const error = await runMovement(auth, (userId) =>
      inventoryService.registerWaste({ lotId: lot.id, quantity, reason, userId }),
    )
    if (error) {
      setActionError(error)
      return
    }

    setAction(null)
    setActionError(null)
    await refreshSummary(lot.productId)
  }

  async function handleAdjust(lot: LotView, delta: number, reason: string): Promise<void> {
    const error = await runMovement(auth, (userId) =>
      inventoryService.adjustStock({ lotId: lot.id, delta, reason, userId }),
    )
    if (error) {
      setActionError(error)
      return
    }

    setAction(null)
    setActionError(null)
    await refreshSummary(lot.productId)
  }

  async function handleSelectLotForEdit(lot: LotView): Promise<void> {
    setEditLotError(null)
    try {
      const soldUnits = await inventoryService.getLotPresentationComboSoldUnits(lot.id)
      setEditLot({ lot, soldUnits })
    } catch {
      setEditLotError(loadInventoryError())
    }
  }

  async function handleSaveLot(
    lot: LotView,
    input: { unitCostCents: number; expiryDate: IsoDate },
  ): Promise<Result<Lot>> {
    let result: Result<Lot>
    try {
      result = await inventoryService.editLot({ lotId: lot.id, ...input })
    } catch {
      const error = saveLotError()
      setEditLotError(error)
      return { ok: false, error }
    }
    if (!result.ok) {
      setEditLotError(result.error)
      return result
    }

    setLots((current) => (current ?? []).map((item) =>
      item.id === lot.id ? { ...item, ...result.value } : item,
    ))
    setEditLot(null)
    setEditLotError(null)
    await refreshSummary(lot.productId)
    return result
  }

  return (
    <LotScreenBody
      availableProducts={availableProducts}
      selectedProductId={selectedProductId}
      selectedProduct={selectedProduct}
      stock={stock}
      lots={lots}
      expiringLotIds={expiringLotIds}
      isLoading={isLoading}
      loadError={visibleLoadError}
      canReceive={auth.can(RECEIVE_LOT)}
      canWaste={auth.can(REGISTER_WASTE)}
      canAdjust={auth.can(ADJUST_STOCK)}
      canEdit={auth.can(EDIT_LOTS)}
      canViewCosts={auth.can(VIEW_COSTS)}
      action={action}
      actionError={actionError}
      editLot={editLot}
      editLotError={editLotError}
      today={today}
      onProductChange={handleProductChange}
      onReceive={handleReceive}
      onWaste={(lot, quantity, reason) => {
        void handleWaste(lot, quantity, reason)
      }}
      onAdjust={(lot, delta, reason) => {
        void handleAdjust(lot, delta, reason)
      }}
      onSelectAction={setAction}
      onClearActionError={() => setActionError(null)}
      onEditLot={(lot) => { void handleSelectLotForEdit(lot) }}
      onSaveLot={handleSaveLot}
      onCancelEdit={() => { setEditLot(null); setEditLotError(null) }}
    />
  )
}

function LotScreenBody({
  availableProducts,
  selectedProductId,
  selectedProduct,
  stock,
  lots,
  expiringLotIds,
  isLoading,
  loadError,
  canReceive,
  canWaste,
  canAdjust,
  canEdit,
  canViewCosts,
  action,
  actionError,
  editLot,
  editLotError,
  today,
  onProductChange,
  onReceive,
  onWaste,
  onAdjust,
  onSelectAction,
  onClearActionError,
  onEditLot,
  onSaveLot,
  onCancelEdit,
}: LotScreenBodyProps) {
  return (
    <div className="w-full">
      <section className="mx-auto max-w-3xl space-y-5">
        <header>
          <p className="text-sm font-semibold tracking-wide text-amber-700 uppercase">Inventario</p>
          <h1 className="mt-1 text-2xl font-semibold text-stone-900">Lotes y mercadería</h1>
          <p className="mt-2 text-stone-600">
            Consulta el stock y los lotes. El Dueño también registra ingresos, mermas y ajustes.
          </p>
        </header>

        {availableProducts.length === 0 ? (
          <p className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
            No hay productos activos para consultar.
          </p>
        ) : (
          <div>
            <label
              htmlFor="lot-screen-product"
              className="block text-sm font-medium text-stone-800"
            >
              Producto a consultar
            </label>
            <select
              id="lot-screen-product"
              className={selectClasses}
              value={selectedProductId}
              onChange={(event) => onProductChange(event.target.value)}
            >
              {availableProducts.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {isLoading ? (
          <p role="status" className="rounded-xl bg-white p-4 text-stone-700 shadow-sm">
            Cargando inventario…
          </p>
        ) : null}

        {loadError ? (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
            {loadError.what} {loadError.why} {loadError.how}
          </p>
        ) : null}

        {!isLoading && !loadError && selectedProduct ? (
          <ProductInventory
            product={selectedProduct}
            availableProducts={availableProducts}
            stock={stock}
            lots={lots}
            expiringLotIds={expiringLotIds}
            canReceive={canReceive}
            canWaste={canWaste}
            canAdjust={canAdjust}
            canEdit={canEdit}
            canViewCosts={canViewCosts}
            action={action}
            actionError={actionError}
            today={today}
            onReceive={onReceive}
            onWaste={onWaste}
            onAdjust={onAdjust}
            onSelectAction={onSelectAction}
            onClearActionError={onClearActionError}
            editLot={editLot}
            editLotError={editLotError}
            onEditLot={onEditLot}
            onSaveLot={onSaveLot}
            onCancelEdit={onCancelEdit}
          />
        ) : null}
      </section>
    </div>
  )
}

function ProductInventory({
  product,
  availableProducts,
  stock,
  lots,
  expiringLotIds,
  canReceive,
  canWaste,
  canAdjust,
  canEdit,
  canViewCosts,
  action,
  actionError,
  editLot,
  editLotError,
  today,
  onReceive,
  onWaste,
  onAdjust,
  onSelectAction,
  onClearActionError,
  onEditLot,
  onSaveLot,
  onCancelEdit,
}: {
  product: ProductView
  availableProducts: ProductView[]
  stock: number | null
  lots: LotView[] | null
  expiringLotIds: ReadonlySet<Id>
  canReceive: boolean
  canWaste: boolean
  canAdjust: boolean
  canEdit: boolean
  canViewCosts: boolean
  action: ActionSelection | null
  actionError: AppError | null
  editLot: EditLotSelection | null
  editLotError: AppError | null
  today: IsoDate
  onReceive: (input: NewLotInput) => Promise<Result<Lot>>
  onWaste: (lot: LotView, quantity: number, reason: WasteReason) => void
  onAdjust: (lot: LotView, delta: number, reason: string) => void
  onSelectAction: (selection: ActionSelection | null) => void
  onClearActionError: () => void
  onEditLot: (lot: LotView) => void
  onSaveLot: (lot: LotView, input: { unitCostCents: number; expiryDate: IsoDate }) => Promise<Result<Lot>>
  onCancelEdit: () => void
}) {
  return (
    <>
      <section aria-labelledby="lot-stock-title" className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 id="lot-stock-title" className="text-lg font-semibold text-stone-900">
          {product.name}
        </h2>
        <p className="mt-2 text-stone-700">Stock disponible: {stock ?? 0} unidades</p>
      </section>

      {canReceive ? (
        <LotForm
          key={product.id}
          products={availableProducts}
          selectedProduct={product}
          onSubmit={onReceive}
        />
      ) : null}

      <LotList
        lots={lots ?? []}
        today={today}
        expiringLotIds={expiringLotIds}
        showCosts={canViewCosts}
        canWaste={canWaste}
        canAdjust={canAdjust}
        canEdit={canEdit}
        onWaste={(lot) => {
          onClearActionError()
          onSelectAction({ mode: 'waste', lot })
        }}
        onAdjust={(lot) => {
          onClearActionError()
          onSelectAction({ mode: 'adjust', lot })
        }}
        onEdit={onEditLot}
      />

      {action ? (
        <LotActionForm
          key={`${action.mode}-${action.lot.id}`}
          mode={action.mode}
          lot={action.lot}
          error={actionError}
          onCancel={() => {
            onSelectAction(null)
            onClearActionError()
          }}
          onSubmitWaste={(quantity, reason) => onWaste(action.lot, quantity, reason)}
          onSubmitAdjust={(delta, reason) => onAdjust(action.lot, delta, reason)}
        />
      ) : null}

      {editLot ? (
        <LotEditForm
          key={editLot.lot.id}
          lot={editLot.lot}
          soldUnits={editLot.soldUnits}
          error={editLotError}
          onCancel={onCancelEdit}
          onSubmit={(input) => onSaveLot(editLot.lot, input)}
        />
      ) : editLotError ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {editLotError.what} {editLotError.why} {editLotError.how}
        </p>
      ) : null}
    </>
  )
}

function LotEditForm({
  lot,
  soldUnits,
  error,
  onCancel,
  onSubmit,
}: {
  lot: LotView
  soldUnits: number
  error: AppError | null
  onCancel: () => void
  onSubmit: (input: { unitCostCents: number; expiryDate: IsoDate }) => Promise<Result<Lot>>
}) {
  const [costText, setCostText] = useState(lot.unitCostCents === null ? '' : centsToInput(lot.unitCostCents))
  const [expiryDate, setExpiryDate] = useState(lot.expiryDate)
  const [confirming, setConfirming] = useState(false)
  const [localError, setLocalError] = useState<AppError | null>(null)

  async function save() {
    const unitCostCents = parseBsToCents(costText)
    if (unitCostCents === null || !expiryDate) {
      setLocalError(invalidActionError('Escribe un costo en bolivianos válido y una fecha de vencimiento.'))
      return
    }
    setLocalError(null)
    await onSubmit({ unitCostCents, expiryDate })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (soldUnits > 0) {
      setConfirming(true)
      return
    }
    void save()
  }

  const displayError = localError ?? error

  return (
    <section aria-labelledby="lot-edit-title" className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 id="lot-edit-title" className="text-lg font-semibold text-stone-900">Editar lote</h2>
      <form className="mt-4 space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="lot-edit-cost" className="block text-sm font-medium text-stone-800">Costo unitario (Bs)</label>
          <input id="lot-edit-cost" className={selectClasses} inputMode="decimal" value={costText} onChange={(event) => setCostText(event.target.value)} />
        </div>
        <div>
          <label htmlFor="lot-edit-expiry" className="block text-sm font-medium text-stone-800">Fecha de vencimiento</label>
          <input id="lot-edit-expiry" className={selectClasses} type="date" value={expiryDate} onChange={(event) => setExpiryDate(event.target.value)} />
        </div>
        {confirming ? (
          <div>
            <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Ya se vendieron {soldUnits} unidades de este lote en cajas o combos. Su ganancia cambiará con el nuevo costo.
            </p>
            <button type="button" className="mt-3 min-h-11 rounded-lg bg-amber-600 px-5 font-medium text-white" onClick={() => void save()}>
              Confirmar cambio
            </button>
          </div>
        ) : (
          <button type="submit" className="min-h-11 rounded-lg bg-amber-600 px-5 font-medium text-white">Guardar cambios</button>
        )}
        {displayError ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{displayError.what} {displayError.why} {displayError.how}</p> : null}
        <button type="button" className="min-h-11 rounded-lg border border-stone-300 px-5 font-medium text-stone-800" onClick={onCancel}>Cancelar</button>
      </form>
    </section>
  )
}

function centsToInput(cents: number): string {
  return `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, '0')}`
}

function LotActionForm({
  mode,
  lot,
  error,
  onCancel,
  onSubmitWaste,
  onSubmitAdjust,
}: {
  mode: 'waste' | 'adjust'
  lot: LotView
  error: AppError | null
  onCancel: () => void
  onSubmitWaste: (quantity: number, reason: WasteReason) => void
  onSubmitAdjust: (delta: number, reason: string) => void
}) {
  const [quantityText, setQuantityText] = useState('1')
  const [wasteReason, setWasteReason] = useState<WasteReason>('expired')
  const [deltaText, setDeltaText] = useState('')
  const [adjustReason, setAdjustReason] = useState('')
  const [localError, setLocalError] = useState<AppError | null>(null)
  const displayError = localError ?? error

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLocalError(null)

    if (mode === 'waste') {
      const quantity = Number(quantityText)
      if (!Number.isInteger(quantity) || quantity <= 0) {
        setLocalError(invalidActionError('Escribe una cantidad entera mayor que cero.'))
        return
      }

      onSubmitWaste(quantity, wasteReason)
      return
    }

    const delta = Number(deltaText)
    if (!Number.isInteger(delta) || delta === 0) {
      setLocalError(invalidActionError('Escribe un cambio entero distinto de cero.'))
      return
    }

    const reason = adjustReason.trim()
    if (reason.length < 3) {
      setLocalError(invalidActionError('Escribe un motivo de al menos 3 caracteres.'))
      return
    }

    onSubmitAdjust(delta, reason)
  }

  return (
    <section aria-labelledby="lot-action-title" className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 id="lot-action-title" className="text-lg font-semibold text-stone-900">
        {mode === 'waste' ? 'Registrar merma' : 'Ajustar lote'}
      </h2>
      <p className="mt-1 text-sm text-stone-600">
        Lote que vence el {formatDate(lot.expiryDate)}.
      </p>

      <form className="mt-4 space-y-4" onSubmit={handleSubmit} noValidate>
        {mode === 'waste' ? (
          <>
            <div>
              <label
                htmlFor="lot-action-quantity"
                className="block text-sm font-medium text-stone-800"
              >
                Cantidad de la merma
              </label>
              <input
                id="lot-action-quantity"
                className={selectClasses}
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={quantityText}
                onChange={(event) => setQuantityText(event.target.value)}
              />
            </div>

            <div>
              <label htmlFor="lot-action-reason" className="block text-sm font-medium text-stone-800">
                Motivo
              </label>
              <select
                id="lot-action-reason"
                className={selectClasses}
                value={wasteReason}
                onChange={(event) => setWasteReason(event.target.value as WasteReason)}
              >
                <option value="expired">Vencido</option>
                <option value="broken">Roto</option>
                <option value="other">Otro</option>
              </select>
            </div>
          </>
        ) : (
          <>
            <div>
              <label htmlFor="lot-action-delta" className="block text-sm font-medium text-stone-800">
                Cambio de unidades
              </label>
              <input
                id="lot-action-delta"
                className={selectClasses}
                type="number"
                step="1"
                inputMode="numeric"
                aria-describedby="lot-action-delta-hint"
                value={deltaText}
                onChange={(event) => setDeltaText(event.target.value)}
              />
              <p id="lot-action-delta-hint" className="mt-1 text-xs text-stone-500">
                Usa un número negativo para descontar y uno positivo para sumar.
              </p>
            </div>

            <div>
              <label
                htmlFor="lot-action-adjust-reason"
                className="block text-sm font-medium text-stone-800"
              >
                Motivo del ajuste
              </label>
              <input
                id="lot-action-adjust-reason"
                className={selectClasses}
                type="text"
                value={adjustReason}
                onChange={(event) => setAdjustReason(event.target.value)}
              />
            </div>
          </>
        )}

        {displayError ? (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
            {displayError.what} {displayError.why} {displayError.how}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className="min-h-11 rounded-lg bg-amber-600 px-5 font-medium text-white hover:bg-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
          >
            {mode === 'waste' ? 'Guardar merma' : 'Guardar ajuste'}
          </button>
          <button
            type="button"
            className="min-h-11 rounded-lg border border-stone-300 px-5 font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
            onClick={onCancel}
          >
            Cancelar
          </button>
        </div>
      </form>
    </section>
  )
}

function isInventoryLoading(
  selectedProduct: ProductView | undefined,
  stock: number | null,
  lots: LotView[] | null,
  loadError: AppError | null,
): boolean {
  return selectedProduct !== undefined && stock === null && lots === null && loadError === null
}

function expiringIdsFor(expiringLots: ExpiringLot[], productId: Id): ReadonlySet<Id> {
  return new Set(
    expiringLots
      .filter((item) => item.productId === productId)
      .map((item) => item.lotId),
  )
}

async function runMovement(
  auth: Pick<AuthService, 'currentUser'>,
  work: (userId: Id) => Promise<Result<unknown>>,
): Promise<AppError | null> {
  const userId = auth.currentUser()?.id
  if (!userId) return notAuthenticatedError()

  try {
    const result = await work(userId)
    return result.ok ? null : result.error
  } catch {
    return saveMovementError()
  }
}

function formatDate(date: IsoDate): string {
  return dateFormatter.format(new Date(`${date}T12:00:00.000Z`))
}

function loadInventoryError(): AppError {
  return {
    code: 'INVENTORY_LOAD_FAILED',
    what: 'No se pudo cargar el inventario.',
    why: 'El dispositivo no respondió al leer los lotes y el stock.',
    how: 'Revisa el espacio libre del teléfono o la tablet y vuelve a intentarlo.',
  }
}

function saveMovementError(): AppError {
  return {
    code: 'INVENTORY_SAVE_FAILED',
    what: 'No se pudo guardar el cambio.',
    why: 'El dispositivo no respondió al guardar el movimiento de stock.',
    how: 'Revisa el espacio libre del teléfono o la tablet y vuelve a intentarlo.',
  }
}

function saveLotError(): AppError {
  return {
    code: 'LOT_EDIT_FAILED',
    what: 'No se pudo corregir el lote.',
    why: 'El dispositivo no respondió al guardar el costo y el vencimiento.',
    how: 'Revisa el espacio libre del teléfono o la tablet y vuelve a intentarlo.',
  }
}

function notAuthenticatedError(what = 'No se pudo guardar el cambio.'): AppError {
  return {
    code: 'NOT_AUTHENTICATED',
    what,
    why: 'No hay una sesión abierta.',
    how: 'Entra con tu usuario y vuelve a intentarlo.',
  }
}

function invalidActionError(why: string): AppError {
  return {
    code: 'INVALID_LOT_ACTION',
    what: 'No se pudo guardar el cambio.',
    why,
    how: 'Revisa el dato y vuelve a intentarlo.',
  }
}
