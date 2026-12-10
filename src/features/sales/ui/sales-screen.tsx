import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { AppError, Cents, Id, IsoDate } from '../../../contracts/common'
import type {
  CashService,
  InventoryService,
  NewPayment,
  NewSale,
  ProductView,
  SalesService,
} from '../../../contracts/services'
import type { Combo, ProductImage, ProductPresentation } from '../../../contracts/entities'
import { todayInLaPaz } from '../../../shared/dates'
import { formatCents, parseBsToCents } from '../domain/money'

/** Servicios mínimos que necesita la pantalla para vender (RF-POS-01). */
export type SalesScreenInventory = Pick<
  InventoryService,
  'listProducts' | 'getStock' | 'listPresentations' | 'listCombos' | 'getComboAvailability' | 'getProductImage'
>
export type SalesScreenCash = Pick<CashService, 'getOpenSession'>

export type SalesScreenProps = {
  inventoryService?: SalesScreenInventory
  salesService?: Pick<SalesService, 'registerSale'>
  cashService?: SalesScreenCash
  sellerId?: Id
  today?: IsoDate
}

type PaymentMethod = 'cash' | 'qr'
type CashStatus = 'unknown' | 'checking' | 'open' | 'closed'
type ScreenMessage = { tone: 'error' | 'success'; text: string }

type CartLine =
  | { type: 'product'; id: string; product: ProductView; quantity: number }
  | { type: 'presentation'; id: string; product: ProductView; presentation: ProductPresentation; quantity: number }
  | { type: 'combo'; id: string; combo: Combo; quantity: number; availableQuantity: number }

type CatalogData = {
  products: ProductView[] | null
  presentations: ProductPresentation[]
  combos: Combo[]
  stockByProductId: Record<Id, number>
  comboAvailabilityById: Record<Id, number>
  loadError: AppError | null
}

type PaymentDraft = { ok: true; value: NewPayment } | { ok: false; message: string }

const PAGE_BUTTON =
  'min-h-11 rounded-xl border border-stone-300 px-4 font-semibold text-stone-800 transition hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:opacity-50'

const PRIMARY_BUTTON =
  'min-h-12 rounded-xl bg-amber-700 px-5 font-bold text-white hover:bg-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:bg-stone-300'

/** Punto de venta: catálogo con favoritos y buscador, ticket en dos columnas (RF-POS-01). */
export function SalesScreen({
  inventoryService,
  salesService,
  cashService,
  sellerId,
  today,
}: SalesScreenProps) {
  const [catalogVersion, setCatalogVersion] = useState(0)
  const catalog = useSalesCatalog(inventoryService, today ?? todayInLaPaz(), catalogVersion)
  const [search, setSearch] = useState('')
  const [cartLines, setCartLines] = useState<CartLine[]>([])
  const [catalogTab, setCatalogTab] = useState<'products' | 'combos'>('products')
  const [selectedProductId, setSelectedProductId] = useState<Id | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [receivedInput, setReceivedInput] = useState('')
  const [qrConfirmed, setQrConfirmed] = useState(false)
  const cashStatus = useCashStatus(cashService, sellerId)
  const [pendingSaleId, setPendingSaleId] = useState<Id | null>(null)
  const checkoutInFlight = useRef(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<ScreenMessage | null>(null)

  const connected = [inventoryService, salesService, cashService, sellerId].every(Boolean)
  const totalCents = cartLines.reduce(
    (total, line) => total + cartLinePrice(line) * line.quantity,
    0,
  )
  const receivedCents = paymentMethod === 'cash' ? parseBsToCents(receivedInput) : null
  const canPay = canPayNow({
    cartCount: cartLines.reduce((count, line) => count + line.quantity, 0),
    cashStatus,
    connected,
    paymentMethod,
    qrConfirmed,
    receivedCents,
    totalCents,
    saving,
  })

  function changeQuantity(lineId: string, amount: 1 | -1) {
    setCartLines((current) => current.flatMap((line) => {
      if (line.id !== lineId) return [line]
      const quantity = Math.max(0, line.quantity + amount)
      return quantity === 0 ? [] : [{ ...line, quantity }]
    }))
    setMessage(null)
    setPendingSaleId(null)
  }

  function addProduct(product: ProductView) {
    addCartLine({ type: 'product', id: `product:${product.id}`, product, quantity: 1 })
  }

  function addPresentation(product: ProductView, presentation: ProductPresentation | null) {
    if (presentation) {
      addCartLine({ type: 'presentation', id: `presentation:${presentation.id}`, product, presentation, quantity: 1 })
    } else {
      addProduct(product)
    }
    setSelectedProductId(null)
  }

  function addCombo(combo: Combo) {
    const availableQuantity = catalog.comboAvailabilityById[combo.id] ?? 0
    const currentQuantity = cartLines.find((line) => line.id === `combo:${combo.id}`)?.quantity ?? 0
    if (currentQuantity >= availableQuantity) {
      setMessage({
        tone: 'error',
        text: `No se pudo agregar el combo. Solo puedes vender ${availableQuantity} con el stock actual. Pide al Dueño que ingrese stock o reduce la cantidad.`,
      })
      return
    }
    addCartLine({
      type: 'combo', id: `combo:${combo.id}`, combo, quantity: 1,
      availableQuantity,
    })
  }

  function addCartLine(line: CartLine) {
    setCartLines((current) => {
      const existing = current.find((item) => item.id === line.id)
      if (existing) return current.map((item) => item.id === line.id ? { ...item, quantity: item.quantity + 1 } : item)
      return [...current, line]
    })
    setMessage(null)
    setPendingSaleId(null)
  }

  function changePaymentMethod(method: PaymentMethod) {
    setPaymentMethod(method)
    setPendingSaleId(null)
  }

  function changeReceived(value: string) {
    setReceivedInput(value)
    setPendingSaleId(null)
  }

  function changeQrConfirmed(confirmed: boolean) {
    setQrConfirmed(confirmed)
    setPendingSaleId(null)
  }

  function resetTicket() {
    setCartLines([])
    setReceivedInput('')
    setQrConfirmed(false)
    setPendingSaleId(null)
  }

  async function checkout() {
    if (checkoutInFlight.current) return
    if (!salesService || !sellerId) return

    const payment = buildPayment(paymentMethod, receivedInput, qrConfirmed)
    if (!payment.ok) {
      setMessage({ tone: 'error', text: payment.message })
      return
    }

    const saleId = pendingSaleId ?? globalThis.crypto.randomUUID()
    const saleDate = today ?? todayInLaPaz()
    checkoutInFlight.current = true
    setPendingSaleId(saleId)
    setSaving(true)
    setMessage(null)

    try {
      const result = await salesService.registerSale(
        {
          id: saleId,
          sellerId,
          lines: cartLines.map(toNewSaleLine),
          payment: payment.value,
        },
        saleDate,
      )

      if (!result.ok) {
        setMessage({ tone: 'error', text: describeError(result.error) })
        return
      }

      setMessage({
        tone: 'success',
        text: `Venta de ${formatCents(result.value.totalCents)} registrada.`,
      })
      resetTicket()
      setCatalogVersion((version) => version + 1)
    } catch {
      setMessage({ tone: 'error', text: describeError(storageError()) })
    } finally {
      checkoutInFlight.current = false
      setSaving(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void checkout()
  }

  return (
    <div className="text-stone-900">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-700">
            Punto de venta
          </p>
          <h1 className="mt-1 text-3xl font-bold">Vender</h1>
        </div>
        {cashStatus === 'open' ? (
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-900">
            Caja abierta
          </span>
        ) : null}
      </header>

      <div data-testid="sales-layout" className="grid gap-5 md:grid-cols-[minmax(0,1fr)_22rem] lg:grid-cols-[minmax(0,1fr)_26rem]">
        <ProductCatalog
          inventoryService={inventoryService}
          connected={connected}
          loadError={catalog.loadError}
          products={catalog.products}
          stockByProductId={catalog.stockByProductId}
          presentations={catalog.presentations}
          combos={catalog.combos}
          comboAvailabilityById={catalog.comboAvailabilityById}
          tab={catalogTab}
          selectedProductId={selectedProductId}
          search={search}
          onTabChange={setCatalogTab}
          onAddProduct={addProduct}
          onAddPresentation={addPresentation}
          onAddCombo={addCombo}
          onSelectProduct={setSelectedProductId}
          onSearchChange={setSearch}
        />
        <TicketPanel
          canPay={canPay}
          cashStatus={cashStatus}
          cartLines={cartLines}
          changeCents={receivedCents === null ? null : receivedCents - totalCents}
          totalCents={totalCents}
          message={message}
          paymentMethod={paymentMethod}
          qrConfirmed={qrConfirmed}
          receivedInput={receivedInput}
          saving={saving}
          onMethodChange={changePaymentMethod}
          onQrConfirmedChange={changeQrConfirmed}
          onQuantityChange={changeQuantity}
          onReceivedChange={changeReceived}
          onSubmit={handleSubmit}
        />
      </div>
    </div>
  )
}

type ProductCatalogProps = {
  inventoryService: SalesScreenInventory | undefined
  connected: boolean
  loadError: AppError | null
  products: ProductView[] | null
  stockByProductId: Record<Id, number>
  presentations: ProductPresentation[]
  combos: Combo[]
  comboAvailabilityById: Record<Id, number>
  tab: 'products' | 'combos'
  selectedProductId: Id | null
  search: string
  onTabChange: (tab: 'products' | 'combos') => void
  onAddProduct: (product: ProductView) => void
  onAddPresentation: (product: ProductView, presentation: ProductPresentation | null) => void
  onAddCombo: (combo: Combo) => void
  onSelectProduct: (productId: Id | null) => void
  onSearchChange: (value: string) => void
}

function ProductCatalog({
  inventoryService,
  connected,
  loadError,
  products,
  stockByProductId,
  presentations,
  combos,
  comboAvailabilityById,
  tab,
  selectedProductId,
  search,
  onTabChange,
  onAddProduct,
  onAddPresentation,
  onAddCombo,
  onSelectProduct,
  onSearchChange,
}: ProductCatalogProps) {
  const visibleProducts = (products ?? []).filter((product) => matchesSearch(product, search))
  const favorites = visibleProducts.filter((product) => product.isFavorite)
  const others = visibleProducts.filter((product) => !product.isFavorite)
  const visibleCombos = combos.filter((combo) => matchesText(combo.name, search))
  const notice = catalogNotice({
    connected,
    loadError,
    products,
    tab,
    visibleCount: tab === 'products' ? visibleProducts.length : null,
  })

  return (
    <section aria-label="Catálogo de venta" className="rounded-2xl bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="products-title" className="text-xl font-bold">{tab === 'products' ? 'Productos' : 'Combos'}</h2>
        <label className="w-full text-sm font-semibold text-stone-700 sm:w-64">
          Buscar producto o combo
          <input
            className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3 text-base font-normal focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </label>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Tipo de artículo">
        <button id="sales-tab-products" type="button" role="tab" aria-controls="sales-catalog-panel" aria-selected={tab === 'products'} className={`${PAGE_BUTTON} ${tab === 'products' ? 'border-amber-700 bg-amber-50 text-amber-900' : ''}`} onClick={() => onTabChange('products')}>Productos</button>
        <button id="sales-tab-combos" type="button" role="tab" aria-controls="sales-catalog-panel" aria-selected={tab === 'combos'} className={`${PAGE_BUTTON} ${tab === 'combos' ? 'border-amber-700 bg-amber-50 text-amber-900' : ''}`} onClick={() => onTabChange('combos')}>Combos</button>
      </div>

      <CatalogItems
        inventoryService={inventoryService}
        tab={tab}
        notice={notice}
        favorites={favorites}
        others={others}
        visibleCombos={visibleCombos}
        products={products ?? []}
        stockByProductId={stockByProductId}
        presentations={presentations}
        comboAvailabilityById={comboAvailabilityById}
        selectedProductId={selectedProductId}
        onAddProduct={onAddProduct}
        onAddPresentation={onAddPresentation}
        onAddCombo={onAddCombo}
        onSelectProduct={onSelectProduct}
      />
    </section>
  )
}

function CatalogItems({
  inventoryService, tab, notice, favorites, others, visibleCombos, products, stockByProductId,
  presentations, comboAvailabilityById, selectedProductId, onAddProduct,
  onAddPresentation, onAddCombo, onSelectProduct,
}: {
  inventoryService: SalesScreenInventory | undefined
  tab: 'products' | 'combos'
  notice: CatalogNoticeData | null
  favorites: ProductView[]
  others: ProductView[]
  visibleCombos: Combo[]
  products: ProductView[]
  stockByProductId: Record<Id, number>
  presentations: ProductPresentation[]
  comboAvailabilityById: Record<Id, number>
  selectedProductId: Id | null
  onAddProduct: (product: ProductView) => void
  onAddPresentation: (product: ProductView, presentation: ProductPresentation | null) => void
  onAddCombo: (combo: Combo) => void
  onSelectProduct: (productId: Id | null) => void
}) {
  return <section id="sales-catalog-panel" role="tabpanel" aria-labelledby={`sales-tab-${tab}`}>
    {notice ? <CatalogNotice notice={notice} /> : null}
    {tab === 'products' ? <ProductGroups
      inventoryService={inventoryService}
      favorites={favorites}
      others={others}
      stockByProductId={stockByProductId}
      presentations={presentations}
      selectedProductId={selectedProductId}
      onAddProduct={onAddProduct}
      onAddPresentation={onAddPresentation}
      onSelectProduct={onSelectProduct}
    /> : <ComboGroup
      combos={visibleCombos}
      products={products}
      stockByProductId={stockByProductId}
      availabilityById={comboAvailabilityById}
      onAdd={onAddCombo}
    />}
  </section>
}

function ProductGroups({ inventoryService, favorites, others, ...props }: {
  inventoryService: SalesScreenInventory | undefined
  favorites: ProductView[]
  others: ProductView[]
  stockByProductId: Record<Id, number>
  presentations: ProductPresentation[]
  selectedProductId: Id | null
  onAddProduct: (product: ProductView) => void
  onAddPresentation: (product: ProductView, presentation: ProductPresentation | null) => void
  onSelectProduct: (productId: Id | null) => void
}) {
  return <>
    {favorites.length > 0 ? <ProductGroup title="Favoritos" products={favorites} inventoryService={inventoryService} {...props} /> : null}
    {others.length > 0 ? <ProductGroup title="Más productos" products={others} inventoryService={inventoryService} {...props} /> : null}
  </>
}

type CatalogNoticeData = { text: string; tone: 'alert' | 'status' }

function CatalogNotice({ notice }: { notice: CatalogNoticeData }) {
  return (
    <p
      className={`mt-4 rounded-xl p-3 text-sm ${
        notice.tone === 'alert' ? 'bg-red-50 text-red-900' : 'bg-stone-100 text-stone-700'
      }`}
      role={notice.tone}
    >
      {notice.text}
    </p>
  )
}

type ProductGroupProps = {
  title: string
  products: ProductView[]
  inventoryService: SalesScreenInventory | undefined
  stockByProductId: Record<Id, number>
  presentations: ProductPresentation[]
  selectedProductId: Id | null
  onAddProduct: (product: ProductView) => void
  onAddPresentation: (product: ProductView, presentation: ProductPresentation | null) => void
  onSelectProduct: (productId: Id | null) => void
}

function ProductGroup({ title, products, inventoryService, stockByProductId, presentations, selectedProductId, onAddProduct, onAddPresentation, onSelectProduct }: ProductGroupProps) {
  return (
    <div className="mt-5">
      <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">{title}</h3>
      <ul className="mt-2 grid grid-cols-2 gap-3 xl:grid-cols-3">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard
              product={product}
              inventoryService={inventoryService}
              stock={stockByProductId[product.id] ?? 0}
              presentations={presentations.filter((item) => item.productId === product.id)}
              selected={selectedProductId === product.id}
              onSelect={() => onSelectProduct(selectedProductId === product.id ? null : product.id)}
              onAddProduct={() => onAddProduct(product)}
              onAddPresentation={(presentation) => onAddPresentation(product, presentation)}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

type ProductCardProps = {
  product: ProductView
  inventoryService: SalesScreenInventory | undefined
  stock: number
  presentations: ProductPresentation[]
  selected: boolean
  onSelect: () => void
  onAddProduct: () => void
  onAddPresentation: (presentation: ProductPresentation | null) => void
}

function ProductCard({ product, inventoryService, stock, presentations, selected, onSelect, onAddProduct, onAddPresentation }: ProductCardProps) {
  const hasPresentations = presentations.length > 0
  return (
    <article className="overflow-hidden rounded-xl border border-stone-200 bg-white">
      <button
        aria-label={hasPresentations ? `Elegir presentación de ${product.name}` : `Agregar ${product.name}`}
        aria-expanded={hasPresentations ? selected : undefined}
        className="block w-full cursor-pointer text-left transition hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        type="button"
        onClick={hasPresentations ? onSelect : onAddProduct}
      >
        <ProductCardImage inventoryService={inventoryService} productId={product.id} productName={product.name} />
        <span className="block min-h-20 p-3">
          <span className="block font-semibold">{product.name}</span>
          <span className="mt-1 block text-sm font-bold text-amber-800">{formatCents(product.priceCents)}</span>
          <span className="mt-1 block text-xs text-stone-600">Stock: {stock} disponibles</span>
        </span>
      </button>
      {selected ? <div className="grid gap-2 border-t border-stone-200 p-2" role="group" aria-label={`Presentaciones de ${product.name}`}>
        <button type="button" className={PAGE_BUTTON} onClick={() => onAddPresentation(null)}>Agregar Unidad {formatCents(product.priceCents)}</button>
        {presentations.map((presentation) => <button key={presentation.id} type="button" className={PAGE_BUTTON} onClick={() => onAddPresentation(presentation)}>
          Agregar {presentation.name} {formatCents(presentation.priceCents)}
        </button>)}
      </div> : null}
    </article>
  )
}

function ProductCardImage({ inventoryService, productId, productName }: {
  inventoryService: SalesScreenInventory | undefined
  productId: Id
  productName: string
}) {
  const imageContainer = useRef<HTMLDivElement>(null)
  const [image, setImage] = useState<ProductImage | null>(null)
  const [failed, setFailed] = useState(false)
  const [isVisible, setIsVisible] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (isVisible || !imageContainer.current) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setIsVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '160px' })
    observer.observe(imageContainer.current)
    return () => observer.disconnect()
  }, [isVisible])

  useEffect(() => {
    if (!inventoryService || !isVisible) return
    let active = true
    void inventoryService.getProductImage(productId).then((productImage) => {
      if (active) setImage(productImage)
    }).catch(() => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [inventoryService, isVisible, productId])

  return <div ref={imageContainer} className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-stone-100">
    {image && !failed ? <img
      alt={productName}
      className="h-full w-full object-cover"
      loading="lazy"
      src={`data:image/jpeg;base64,${image.dataBase64}`}
      onError={() => setFailed(true)}
    /> : <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-white text-2xl font-semibold text-stone-500">
      {productName.trim().charAt(0).toLocaleUpperCase('es') || '•'}
    </span>}
  </div>
}

function ComboGroup({ combos, products, stockByProductId, availabilityById, onAdd }: {
  combos: Combo[]
  products: ProductView[]
  stockByProductId: Record<Id, number>
  availabilityById: Record<Id, number>
  onAdd: (combo: Combo) => void
}) {
  const productNames = new Map(products.map((product) => [product.id, product.name]))
  if (combos.length === 0) return <p className="mt-4 text-stone-600">No hay combos activos que coincidan.</p>
  return <ul className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-3">
    {combos.map((combo) => {
      const available = availabilityById[combo.id] ?? 0
      const missing = combo.components.find((component) => (stockByProductId[component.productId] ?? 0) < component.quantity)
      const missingName = missing ? productNames.get(missing.productId) ?? 'un componente' : null
      return <li key={combo.id}>
        <article className="h-full overflow-hidden rounded-xl border border-stone-200 bg-white">
          <div aria-hidden="true" className="flex aspect-[4/3] items-center justify-center bg-stone-100 text-sm text-stone-400">Imagen</div>
          <div className="p-3">
            <h3 className="font-semibold">{combo.name}</h3>
            <p className="mt-1 text-sm text-stone-600">{combo.components.map((component) => `${productNames.get(component.productId) ?? 'Producto'} × ${component.quantity}`).join(' · ')}</p>
            <p className="mt-2 font-bold text-amber-800">{formatCents(combo.priceCents)}</p>
            <p className="mt-1 text-sm text-stone-600">Se pueden vender: {available}</p>
            {available === 0 ? <p className="mt-1 text-sm text-red-800">{missingName
              ? `Sin stock de ${missingName}. Pide al Dueño que revise el inventario.`
              : 'Este combo no está disponible porque un componente está inactivo o no existe. Pide al Dueño que lo revise.'}</p> : null}
            <button type="button" className={`${PAGE_BUTTON} mt-3 w-full`} disabled={available === 0} onClick={() => onAdd(combo)} aria-label={`Agregar ${combo.name}`}>
              Agregar combo
            </button>
          </div>
        </article>
      </li>
    })}
  </ul>
}

type TicketPanelProps = {
  canPay: boolean
  cashStatus: CashStatus
  cartLines: CartLine[]
  changeCents: Cents | null
  totalCents: Cents
  message: ScreenMessage | null
  paymentMethod: PaymentMethod
  qrConfirmed: boolean
  receivedInput: string
  saving: boolean
  onMethodChange: (method: PaymentMethod) => void
  onQrConfirmedChange: (confirmed: boolean) => void
  onQuantityChange: (productId: Id, amount: 1 | -1) => void
  onReceivedChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

function TicketPanel({
  canPay,
  cashStatus,
  cartLines,
  changeCents,
  message,
  paymentMethod,
  qrConfirmed,
  receivedInput,
  saving,
  totalCents,
  onMethodChange,
  onQrConfirmedChange,
  onQuantityChange,
  onReceivedChange,
  onSubmit,
}: TicketPanelProps) {
  return (
    <section
      aria-labelledby="ticket-title"
      className="rounded-2xl bg-white p-4 shadow-sm sm:p-6 md:sticky md:top-4 md:self-start"
    >
      <h2 id="ticket-title" className="text-xl font-bold">
        Ticket
      </h2>

      {cartLines.length > 0 ? (
        <ul className="mt-4 divide-y divide-stone-200">
          {cartLines.map((line) => (
            <li key={line.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{cartLineName(line)}</p>
                <p className="text-sm text-stone-500">
                  {cartLineTypeName(line)} · {line.quantity} × {formatCents(cartLinePrice(line))}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  aria-label={`Quitar una unidad de ${cartLineName(line)}`}
                  className="min-h-11 w-11 rounded-lg border border-stone-300 text-lg font-bold text-stone-700 hover:bg-stone-100"
                  type="button"
                  onClick={() => onQuantityChange(line.id, -1)}
                >
                  −
                </button>
                <span
                  aria-label={`Cantidad de ${cartLineName(line)}`}
                  className="w-8 text-center font-semibold"
                >
                  {line.quantity}
                </span>
                <button
                  aria-label={`Agregar una unidad de ${cartLineName(line)}`}
                  className="min-h-11 w-11 rounded-lg bg-amber-700 text-lg font-bold text-white hover:bg-amber-800"
                  type="button"
                  disabled={line.type === 'combo' && line.quantity >= line.availableQuantity}
                  onClick={() => onQuantityChange(line.id, 1)}
                >
                  +
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-stone-500">Agrega productos para iniciar la venta.</p>
      )}

      <div className="mt-4 flex justify-between border-t border-stone-200 pt-4 text-lg font-bold">
        <span>Total</span>
        <span>{formatCents(totalCents)}</span>
      </div>

      <form className="mt-5 space-y-4" onSubmit={onSubmit}>
        <PaymentSection
          changeCents={changeCents}
          paymentMethod={paymentMethod}
          qrConfirmed={qrConfirmed}
          receivedInput={receivedInput}
          onMethodChange={onMethodChange}
          onQrConfirmedChange={onQrConfirmedChange}
          onReceivedChange={onReceivedChange}
        />

        {cashStatus === 'closed' ? (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="status">
            No tienes una caja abierta. Abre tu caja para vender.{' '}
            <a className="font-semibold underline" href="#/caja">
              Ir a caja
            </a>
          </p>
        ) : null}

        <button className={`${PRIMARY_BUTTON} w-full`} disabled={!canPay} type="submit">
          {saving ? 'Guardando…' : 'Cobrar'}
        </button>

        {message ? (
          <p
            className={`rounded-xl p-3 text-sm font-medium ${
              message.tone === 'success'
                ? 'bg-emerald-50 text-emerald-900'
                : 'bg-red-50 text-red-900'
            }`}
            role={message.tone === 'success' ? 'status' : 'alert'}
          >
            {message.text}
          </p>
        ) : null}
      </form>
    </section>
  )
}

type PaymentSectionProps = {
  changeCents: Cents | null
  paymentMethod: PaymentMethod
  qrConfirmed: boolean
  receivedInput: string
  onMethodChange: (method: PaymentMethod) => void
  onQrConfirmedChange: (confirmed: boolean) => void
  onReceivedChange: (value: string) => void
}

function PaymentSection({
  changeCents,
  paymentMethod,
  qrConfirmed,
  receivedInput,
  onMethodChange,
  onQrConfirmedChange,
  onReceivedChange,
}: PaymentSectionProps) {
  const methods: PaymentMethod[] = ['cash', 'qr']
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Método de pago</legend>
      <div className="grid grid-cols-2 gap-2">
        {methods.map((method) => (
          <button
            aria-pressed={paymentMethod === method}
            className={`${PAGE_BUTTON} px-2 text-sm ${
              paymentMethod === method ? 'border-amber-700 bg-amber-50 text-amber-900' : ''
            }`}
            key={method}
            type="button"
            onClick={() => onMethodChange(method)}
          >
            {paymentMethodName(method)}
          </button>
        ))}
      </div>

      {paymentMethod === 'cash' ? (
        <div className="mt-3">
          <label className="text-sm font-semibold text-stone-700" htmlFor="received-cents">
            Efectivo recibido (Bs)
          </label>
          <input
            className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3 text-base focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600"
            id="received-cents"
            inputMode="decimal"
            placeholder="Ej. 100 o 100,50"
            value={receivedInput}
            onChange={(event) => onReceivedChange(event.target.value)}
          />
          {changeCents !== null ? (
            <p className="mt-2 text-sm font-semibold" role="status">
              {changeCents >= 0
                ? `Vuelto: ${formatCents(changeCents)}`
                : `Falta: ${formatCents(Math.abs(changeCents))}`}
            </p>
          ) : null}
        </div>
      ) : paymentMethod === 'qr' ? (
        <label className="mt-3 flex min-h-11 items-center gap-2 text-sm font-medium text-stone-700">
          <input
            checked={qrConfirmed}
            className="size-5 accent-amber-700"
            type="checkbox"
            onChange={(event) => onQrConfirmedChange(event.target.checked)}
          />
          Confirmo que recibí el comprobante QR
        </label>
      ) : null}
    </fieldset>
  )
}

function useSalesCatalog(
  inventoryService: SalesScreenInventory | undefined,
  today: IsoDate,
  revision: number,
): CatalogData {
  const [data, setData] = useState<CatalogData>({
    products: inventoryService ? null : [], presentations: [], combos: [],
    stockByProductId: {}, comboAvailabilityById: {}, loadError: null,
  })

  useEffect(() => {
    if (!inventoryService) return

    let active = true
    void Promise.all([
      inventoryService.listProducts(), inventoryService.listPresentations(), inventoryService.listCombos(),
    ]).then(async ([allProducts, allPresentations, allCombos]) => {
      const products = allProducts.filter((product) => product.active)
      const productIds = new Set(products.map((product) => product.id))
      const presentations = allPresentations.filter((item) => item.active && productIds.has(item.productId))
      const combos = allCombos.filter((combo) => combo.active)
      const [stocks, comboAvailability] = await Promise.all([
        Promise.all(products.map((product) => inventoryService.getStock(product.id, today))),
        Promise.all(combos.map((combo) => inventoryService.getComboAvailability(combo.id, today))),
      ])
      if (!active) return
      setData({
        products,
        presentations,
        combos,
        stockByProductId: Object.fromEntries(products.map((product, index) => [product.id, stocks[index] ?? 0])),
        comboAvailabilityById: Object.fromEntries(combos.map((combo, index) => {
          const result = comboAvailability[index]
          return [combo.id, result?.ok ? result.value.availableQuantity : 0]
        })),
        loadError: null,
      })
    }).catch(() => {
      if (active) setData((current) => ({ ...current, products: [], loadError: productsLoadError() }))
    })

    return () => {
      active = false
    }
  }, [inventoryService, today, revision])

  return data
}

function useCashStatus(
  cashService: SalesScreenCash | undefined,
  sellerId: Id | undefined,
): CashStatus {
  const [status, setStatus] = useState<CashStatus>(cashService && sellerId ? 'checking' : 'unknown')

  useEffect(() => {
    if (!cashService || !sellerId) return

    let active = true
    void cashService
      .getOpenSession(sellerId)
      .then((session) => {
        if (active) setStatus(session ? 'open' : 'closed')
      })
      .catch(() => {
        if (active) setStatus('unknown')
      })

    return () => {
      active = false
    }
  }, [cashService, sellerId])

  return status
}

type CanPayInput = {
  cartCount: number
  cashStatus: CashStatus
  connected: boolean
  paymentMethod: PaymentMethod
  qrConfirmed: boolean
  receivedCents: Cents | null
  totalCents: Cents
  saving: boolean
}

function canPayNow(input: CanPayInput): boolean {
  if (!input.connected || input.cartCount === 0 || input.saving) return false
  if (input.cashStatus !== 'open') return false
  if (input.paymentMethod === 'cash') return input.receivedCents !== null
  if (input.paymentMethod === 'qr') return input.qrConfirmed
  return false
}

function catalogNotice(input: {
  connected: boolean
  loadError: AppError | null
  products: ProductView[] | null
  tab: 'products' | 'combos'
  visibleCount: number | null
}): CatalogNoticeData | null {
  if (!input.connected) {
    return {
      tone: 'status',
      text: 'No se pudieron cargar los datos del punto de venta. Recarga la aplicación e inténtalo de nuevo.',
    }
  }
  if (input.loadError) return { tone: 'alert', text: describeError(input.loadError) }
  if (input.products === null) return { tone: 'status', text: 'Cargando productos…' }
  if (input.tab === 'products' && input.products.length === 0) {
    return {
      tone: 'status',
      text: 'No hay productos activos. Pídele al Dueño que cargue el inventario.',
    }
  }
  if (input.visibleCount === 0) {
    return { tone: 'status', text: 'Ningún producto coincide con la búsqueda.' }
  }
  return null
}

function matchesSearch(product: ProductView, search: string): boolean {
  return matchesText(product.name, search)
}

function matchesText(name: string, search: string): boolean {
  const term = search.trim().toLocaleLowerCase('es')
  return term === '' || name.toLocaleLowerCase('es').includes(term)
}

function cartLinePrice(line: CartLine): Cents {
  if (line.type === 'product') return line.product.priceCents
  if (line.type === 'presentation') return line.presentation.priceCents
  return line.combo.priceCents
}

function cartLineName(line: CartLine): string {
  if (line.type === 'product' || line.type === 'presentation') return line.product.name
  return line.combo.name
}

function cartLineTypeName(line: CartLine): string {
  if (line.type === 'product') return 'Unidad'
  if (line.type === 'presentation') return line.presentation.name
  return 'Combo'
}

function toNewSaleLine(line: CartLine): NewSale['lines'][number] {
  if (line.type === 'product') return { productId: line.product.id, quantity: line.quantity }
  if (line.type === 'presentation') return { type: 'presentation', presentationId: line.presentation.id, quantity: line.quantity }
  return { type: 'combo', comboId: line.combo.id, quantity: line.quantity }
}

function buildPayment(
  method: PaymentMethod,
  receivedInput: string,
  qrConfirmed: boolean,
): PaymentDraft {
  if (method === 'qr') {
    if (!qrConfirmed) {
      return { ok: false, message: 'Confirma el comprobante del QR antes de cobrar.' }
    }
    return { ok: true, value: { type: 'qr', receiptConfirmed: true } }
  }

  const receivedCents = parseBsToCents(receivedInput)
  if (receivedCents === null) {
    return {
      ok: false,
      message: 'Escribe el efectivo recibido, por ejemplo 100 o 100,50.',
    }
  }

  return { ok: true, value: { type: 'cash', receivedCents } }
}

function paymentMethodName(method: PaymentMethod): string {
  return method === 'cash' ? 'Efectivo' : 'QR'
}

function describeError(error: AppError): string {
  return `${error.what} ${error.why} ${error.how}`
}

function productsLoadError(): AppError {
  return {
    code: 'PRODUCTS_LOAD_ERROR',
    what: 'No se pudieron cargar los productos.',
    why: 'El inventario del dispositivo no respondió a tiempo.',
    how: 'Recarga la aplicación e inténtalo de nuevo.',
  }
}

function storageError(): AppError {
  return {
    code: 'STORAGE_ERROR',
    what: 'No se pudo guardar la venta.',
    why: 'La venta no se guardó porque falló el almacenamiento del dispositivo.',
    how: 'Vuelve a intentarlo. Si el problema continúa, reinicia la aplicación.',
  }
}
