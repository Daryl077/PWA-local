import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { AppError, Cents, Id, IsoDate } from '../../../contracts/common'
import type {
  CashService,
  CustomerOption,
  CustomersService,
  InventoryService,
  NewPayment,
  ProductView,
  SalesService,
} from '../../../contracts/services'
import { todayInLaPaz } from '../../../shared/dates'
import { formatCents, parseBsToCents } from '../domain/money'

/** Servicios mínimos que necesita la pantalla para vender (RF-POS-01). */
export type SalesScreenInventory = Pick<InventoryService, 'listProducts'>
export type SalesScreenCash = Pick<CashService, 'getOpenSession'>

export type SalesScreenProps = {
  inventoryService?: SalesScreenInventory
  salesService?: Pick<SalesService, 'registerSale'>
  customersService?: Pick<CustomersService, 'listCustomerOptions'>
  cashService?: SalesScreenCash
  sellerId?: Id
  today?: IsoDate
}

type PaymentMethod = 'cash' | 'qr' | 'credit'
type CashStatus = 'unknown' | 'checking' | 'open' | 'closed'
type ScreenMessage = { tone: 'error' | 'success'; text: string }

type CartLine = { product: ProductView; quantity: number }

type PaymentDraft = { ok: true; value: NewPayment } | { ok: false; message: string }

const PAGE_BUTTON =
  'min-h-11 rounded-xl border border-stone-300 px-4 font-semibold text-stone-800 transition hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:opacity-50'

const PRIMARY_BUTTON =
  'min-h-12 rounded-xl bg-amber-700 px-5 font-bold text-white hover:bg-amber-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:cursor-not-allowed disabled:bg-stone-300'

/** Punto de venta: catálogo con favoritos y buscador, ticket en dos columnas (RF-POS-01). */
export function SalesScreen({
  inventoryService,
  salesService,
  customersService,
  cashService,
  sellerId,
  today,
}: SalesScreenProps) {
  const { loadError, products } = useActiveProducts(inventoryService)
  const [search, setSearch] = useState('')
  const [quantities, setQuantities] = useState<Record<Id, number>>({})
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const { customerOptions, refreshCustomerOptions } = useCustomerOptions(customersService)
  const [receivedInput, setReceivedInput] = useState('')
  const [qrConfirmed, setQrConfirmed] = useState(false)
  const cashStatus = useCashStatus(cashService, sellerId)
  const [pendingSaleId, setPendingSaleId] = useState<Id | null>(null)
  const checkoutInFlight = useRef(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<ScreenMessage | null>(null)

  const connected = [inventoryService, salesService, cashService, sellerId].every(Boolean)
  const cartLines = cartLinesFrom(products, quantities)
  const totalCents = cartLines.reduce(
    (total, line) => total + line.product.priceCents * line.quantity,
    0,
  )
  const receivedCents = paymentMethod === 'cash' ? parseBsToCents(receivedInput) : null
  const canPay = canPayNow({
    cartCount: cartLines.length,
    cashStatus,
    connected,
    paymentMethod,
    qrConfirmed,
    receivedCents,
    totalCents,
    selectedCustomer: customerOptions.find((customer) => customer.id === selectedCustomerId),
    saving,
  })

  function changeQuantity(productId: Id, amount: 1 | -1) {
    setQuantities((current) => ({
      ...current,
      [productId]: Math.max(0, (current[productId] ?? 0) + amount),
    }))
    setMessage(null)
    setPendingSaleId(null)
  }

  function changePaymentMethod(method: PaymentMethod) {
    setPaymentMethod(method)
    setPendingSaleId(null)
  }

  function changeCustomer(customerId: string) {
    setSelectedCustomerId(customerId)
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
    setQuantities({})
    setReceivedInput('')
    setQrConfirmed(false)
    setPendingSaleId(null)
  }

  async function checkout() {
    if (checkoutInFlight.current) return
    if (!salesService || !sellerId) return

    const payment = buildPayment(paymentMethod, receivedInput, qrConfirmed, selectedCustomerId)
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
          lines: cartLines.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
          })),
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
      if (paymentMethod === 'credit') await refreshCustomerOptions()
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

      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_22rem] lg:grid-cols-[minmax(0,1fr)_26rem]">
        <ProductCatalog
          connected={connected}
          loadError={loadError}
          products={products}
          quantities={quantities}
          search={search}
          onAdd={(productId) => changeQuantity(productId, 1)}
          onSearchChange={setSearch}
        />
        <TicketPanel
          canPay={canPay}
          canUseCredit={Boolean(customersService)}
          cashStatus={cashStatus}
          cartLines={cartLines}
          changeCents={receivedCents === null ? null : receivedCents - totalCents}
          message={message}
          paymentMethod={paymentMethod}
          customerOptions={customerOptions}
          selectedCustomerId={selectedCustomerId}
          onCustomerChange={changeCustomer}
          qrConfirmed={qrConfirmed}
          receivedInput={receivedInput}
          saving={saving}
          totalCents={totalCents}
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
  connected: boolean
  loadError: AppError | null
  products: ProductView[] | null
  quantities: Record<Id, number>
  search: string
  onAdd: (productId: Id) => void
  onSearchChange: (value: string) => void
}

function ProductCatalog({
  connected,
  loadError,
  products,
  quantities,
  search,
  onAdd,
  onSearchChange,
}: ProductCatalogProps) {
  const visibleProducts = (products ?? []).filter((product) => matchesSearch(product, search))
  const favorites = visibleProducts.filter((product) => product.isFavorite)
  const others = visibleProducts.filter((product) => !product.isFavorite)
  const notice = catalogNotice({
    connected,
    loadError,
    products,
    visibleCount: visibleProducts.length,
  })

  return (
    <section aria-labelledby="products-title" className="rounded-2xl bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="products-title" className="text-xl font-bold">
          Productos
        </h2>
        <label className="w-full text-sm font-semibold text-stone-700 sm:w-64">
          Buscar producto
          <input
            className="mt-1 min-h-11 w-full rounded-lg border border-stone-300 px-3 text-base font-normal focus:border-amber-600 focus:outline-2 focus:outline-offset-1 focus:outline-amber-600"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </label>
      </div>

      {notice ? <CatalogNotice notice={notice} /> : null}

      {favorites.length > 0 ? (
        <ProductGroup
          title="Favoritos"
          products={favorites}
          quantities={quantities}
          onAdd={onAdd}
        />
      ) : null}

      {others.length > 0 ? (
        <ProductGroup
          title="Más productos"
          products={others}
          quantities={quantities}
          onAdd={onAdd}
        />
      ) : null}
    </section>
  )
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
  quantities: Record<Id, number>
  onAdd: (productId: Id) => void
}

function ProductGroup({ title, products, quantities, onAdd }: ProductGroupProps) {
  return (
    <div className="mt-5">
      <h3 className="text-sm font-bold uppercase tracking-wide text-stone-500">{title}</h3>
      <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} quantity={quantities[product.id] ?? 0} onAdd={onAdd} />
          </li>
        ))}
      </ul>
    </div>
  )
}

type ProductCardProps = {
  product: ProductView
  quantity: number
  onAdd: (productId: Id) => void
}

function ProductCard({ product, quantity, onAdd }: ProductCardProps) {
  return (
    <button
      aria-label={`Agregar ${product.name}`}
      className="flex min-h-24 w-full flex-col justify-between rounded-xl border border-stone-200 p-3 text-left transition hover:border-amber-400 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
      type="button"
      onClick={() => onAdd(product.id)}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="font-semibold">{product.name}</span>
        {quantity > 0 ? (
          <span className="rounded-full bg-amber-700 px-2 py-0.5 text-xs font-bold text-white">
            {quantity}
          </span>
        ) : null}
      </span>
      <span className="mt-2 block text-sm font-bold text-amber-800">
        {formatCents(product.priceCents)}
      </span>
    </button>
  )
}

type TicketPanelProps = {
  canPay: boolean
  canUseCredit: boolean
  cashStatus: CashStatus
  cartLines: CartLine[]
  changeCents: Cents | null
  message: ScreenMessage | null
  paymentMethod: PaymentMethod
  customerOptions: CustomerOption[]
  selectedCustomerId: string
  qrConfirmed: boolean
  receivedInput: string
  saving: boolean
  totalCents: Cents
  onMethodChange: (method: PaymentMethod) => void
  onCustomerChange: (customerId: string) => void
  onQrConfirmedChange: (confirmed: boolean) => void
  onQuantityChange: (productId: Id, amount: 1 | -1) => void
  onReceivedChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

function TicketPanel({
  canPay,
  canUseCredit,
  cashStatus,
  cartLines,
  changeCents,
  message,
  paymentMethod,
  customerOptions,
  selectedCustomerId,
  qrConfirmed,
  receivedInput,
  saving,
  totalCents,
  onMethodChange,
  onCustomerChange,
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
          {cartLines.map(({ product, quantity }) => (
            <li key={product.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{product.name}</p>
                <p className="text-sm text-stone-500">
                  {quantity} × {formatCents(product.priceCents)}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  aria-label={`Quitar una unidad de ${product.name}`}
                  className="min-h-11 w-11 rounded-lg border border-stone-300 text-lg font-bold text-stone-700 hover:bg-stone-100"
                  type="button"
                  onClick={() => onQuantityChange(product.id, -1)}
                >
                  −
                </button>
                <span
                  aria-label={`Cantidad de ${product.name}`}
                  className="w-8 text-center font-semibold"
                >
                  {quantity}
                </span>
                <button
                  aria-label={`Agregar una unidad de ${product.name}`}
                  className="min-h-11 w-11 rounded-lg bg-amber-700 text-lg font-bold text-white hover:bg-amber-800"
                  type="button"
                  onClick={() => onQuantityChange(product.id, 1)}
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
          canUseCredit={canUseCredit}
          customerOptions={customerOptions}
          selectedCustomerId={selectedCustomerId}
          totalCents={totalCents}
          onCustomerChange={onCustomerChange}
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
  canUseCredit: boolean
  customerOptions: CustomerOption[]
  selectedCustomerId: string
  totalCents: Cents
  qrConfirmed: boolean
  receivedInput: string
  onMethodChange: (method: PaymentMethod) => void
  onCustomerChange: (customerId: string) => void
  onQrConfirmedChange: (confirmed: boolean) => void
  onReceivedChange: (value: string) => void
}

function PaymentSection({
  changeCents,
  paymentMethod,
  canUseCredit,
  customerOptions,
  selectedCustomerId,
  totalCents,
  qrConfirmed,
  receivedInput,
  onMethodChange,
  onCustomerChange,
  onQrConfirmedChange,
  onReceivedChange,
}: PaymentSectionProps) {
  const methods: PaymentMethod[] = canUseCredit ? ['cash', 'qr', 'credit'] : ['cash', 'qr']
  const selectedCustomer = customerOptions.find((customer) => customer.id === selectedCustomerId)
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Método de pago</legend>
      <div className="grid grid-cols-3 gap-2">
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
      ) : (
        <div className="mt-3 space-y-2">
          <label className="block text-sm font-semibold text-stone-700" htmlFor="credit-customer">
            Cliente para crédito
          </label>
          <select
            className="min-h-11 w-full rounded-lg border border-stone-300 px-3"
            id="credit-customer"
            value={selectedCustomerId}
            onChange={(event) => onCustomerChange(event.target.value)}
          >
            <option value="">Elige un cliente</option>
            {customerOptions.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name} · {formatCents(customer.availableCreditCents)}
              </option>
            ))}
          </select>
          <p className="text-sm text-stone-700" role="status">
            Disponible: {selectedCustomer ? formatCents(selectedCustomer.availableCreditCents) : formatCents(0)}
          </p>
          {selectedCustomer && selectedCustomer.availableCreditCents < totalCents ? (
            <p className="text-sm text-red-800" role="alert">El crédito disponible no cubre esta venta.</p>
          ) : null}
          {customerOptions.length === 0 ? <p className="text-sm text-stone-600">No hay clientes activos disponibles.</p> : null}
        </div>
      )}
    </fieldset>
  )
}

function useActiveProducts(inventoryService: SalesScreenInventory | undefined) {
  const [products, setProducts] = useState<ProductView[] | null>(inventoryService ? null : [])
  const [loadError, setLoadError] = useState<AppError | null>(null)

  useEffect(() => {
    if (!inventoryService) return

    let active = true
    void inventoryService
      .listProducts()
      .then((items) => {
        if (active) setProducts(items.filter((product) => product.active))
      })
      .catch(() => {
        if (active) setLoadError(productsLoadError())
      })

    return () => {
      active = false
    }
  }, [inventoryService])

  return { products, loadError }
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

function useCustomerOptions(customersService: SalesScreenProps['customersService']) {
  const [customerOptions, setCustomerOptions] = useState<CustomerOption[]>([])

  useEffect(() => {
    if (!customersService) return

    let active = true
    void customersService.listCustomerOptions().then((options) => {
      if (active) setCustomerOptions(options)
    }).catch(() => {
      if (active) setCustomerOptions([])
    })
    return () => { active = false }
  }, [customersService])

  async function refreshCustomerOptions() {
    if (!customersService) return
    try {
      setCustomerOptions(await customersService.listCustomerOptions())
    } catch {
      setCustomerOptions([])
    }
  }

  return { customerOptions, refreshCustomerOptions }
}

type CanPayInput = {
  cartCount: number
  cashStatus: CashStatus
  connected: boolean
  paymentMethod: PaymentMethod
  qrConfirmed: boolean
  receivedCents: Cents | null
  totalCents: Cents
  selectedCustomer: CustomerOption | undefined
  saving: boolean
}

function canPayNow(input: CanPayInput): boolean {
  if (!input.connected || input.cartCount === 0 || input.saving) return false
  if (input.cashStatus === 'closed') return false
  if (input.paymentMethod === 'cash') return input.receivedCents !== null
  if (input.paymentMethod === 'qr') return input.qrConfirmed
  return Boolean(input.selectedCustomer && input.selectedCustomer.availableCreditCents >= input.totalCents)
}

function catalogNotice(input: {
  connected: boolean
  loadError: AppError | null
  products: ProductView[] | null
  visibleCount: number
}): CatalogNoticeData | null {
  if (!input.connected) {
    return {
      tone: 'status',
      text: 'No se pudieron cargar los datos del punto de venta. Recarga la aplicación e inténtalo de nuevo.',
    }
  }
  if (input.loadError) return { tone: 'alert', text: describeError(input.loadError) }
  if (input.products === null) return { tone: 'status', text: 'Cargando productos…' }
  if (input.products.length === 0) {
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

function cartLinesFrom(
  products: readonly ProductView[] | null,
  quantities: Record<Id, number>,
): CartLine[] {
  if (!products) return []

  return products.flatMap((product) => {
    const quantity = quantities[product.id] ?? 0
    return quantity > 0 ? [{ product, quantity }] : []
  })
}

function matchesSearch(product: ProductView, search: string): boolean {
  const term = search.trim().toLocaleLowerCase('es')
  return term === '' || product.name.toLocaleLowerCase('es').includes(term)
}

function buildPayment(
  method: PaymentMethod,
  receivedInput: string,
  qrConfirmed: boolean,
  customerId: Id,
): PaymentDraft {
  if (method === 'credit') {
    if (!customerId) return { ok: false, message: 'Elige un cliente para registrar la venta a crédito.' }
    return { ok: true, value: { type: 'credit', customerId } }
  }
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
  if (method === 'cash') return 'Efectivo'
  if (method === 'qr') return 'QR'
  return 'Crédito'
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
