import { useCallback, useEffect, useState } from 'react'
import type { AppError, Cents, Id, IsoDate } from '../../../contracts/common'
import type { Product, Purchase, Supplier, SupplierPayment } from '../../../contracts/entities'
import type { AuthService, InventoryService, PurchasesService } from '../../../contracts/services'
import { todayInLaPaz } from '../../../shared/dates'
import {
  analyzeCreditPurchases,
  type CreditAlertsSummary,
  type CreditPurchaseSummary,
} from '../domain/credit-alerts'
import { CreditKpiCards } from './CreditKpiCards'
import { CreditsTab } from './CreditsTab'
import { formatBs } from './format'
import { PaymentModal } from './PaymentModal'
import {
  PurchaseModal,
  type NewPurchaseLineState,
  type PurchaseFormState,
} from './PurchaseModal'
import { PurchasesTab } from './PurchasesTab'
import { SupplierModal, type SupplierFormState } from './SupplierModal'
import { SuppliersTab } from './SuppliersTab'

export type PurchasesScreenProps = {
  purchasesService: PurchasesService
  inventoryService?: InventoryService
  auth?: Pick<AuthService, 'can' | 'currentUser'>
  today?: IsoDate
  products?: Product[]
  onBack?: () => void
}

type Tab = 'purchases' | 'credits' | 'suppliers'

function UnauthorizedCard({ onBack }: { onBack?: () => void }) {
  return (
    <div className="mx-auto max-w-lg p-4 sm:p-6" data-testid="unauthorized-view">
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-900 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🔒</span>
          <h2 className="text-xl font-bold">Acceso restringido</h2>
        </div>
        <p className="mt-3 text-sm text-red-800">
          Solo el Dueño tiene permisos para gestionar proveedores, registrar compras y administrar créditos.
        </p>
        <p className="mt-2 text-xs text-red-700">
          Inicia sesión con la cuenta del Dueño para acceder a este módulo.
        </p>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mt-6 min-h-[44px] w-full rounded-xl bg-red-600 px-4 py-2 font-semibold text-white transition hover:bg-red-700"
          >
            Volver al inicio
          </button>
        )}
      </div>
    </div>
  )
}

function parsePurchaseLines(lines: NewPurchaseLineState[]): {
  error: string | null
  parsedLines: Array<{
    productId: Id
    quantity: number
    expiryDate: IsoDate
    unitCostCents: Cents
    acceptExpired?: boolean
  }>
} {
  const parsedLines = []
  let index = 0
  for (const l of lines) {
    index += 1
    const costFloat = Number.parseFloat(l.unitCostBs)
    if (Number.isNaN(costFloat) || costFloat < 0) {
      return { error: `El costo en la fila ${index} no es válido.`, parsedLines: [] }
    }
    if (l.quantity <= 0) {
      return { error: `La cantidad en la fila ${index} debe ser mayor a 0.`, parsedLines: [] }
    }
    if (!l.expiryDate) {
      return { error: `Ingresa la fecha de vencimiento en la fila ${index}.`, parsedLines: [] }
    }
    parsedLines.push({
      productId: l.productId,
      quantity: l.quantity,
      expiryDate: l.expiryDate,
      unitCostCents: Math.round(costFloat * 100),
      acceptExpired: l.acceptExpired,
    })
  }
  return { error: null, parsedLines }
}

function validatePurchaseSubmission(form: PurchaseFormState): {
  error: string | null
  initialPaidCents?: Cents
  parsedLines: Array<{
    productId: Id
    quantity: number
    expiryDate: IsoDate
    unitCostCents: Cents
    acceptExpired?: boolean
  }>
} {
  if (!form.supplierId) {
    return { error: 'Selecciona un proveedor válido.', parsedLines: [] }
  }
  if (form.lines.length === 0) {
    return { error: 'Agrega al menos un producto a la compra.', parsedLines: [] }
  }

  const { error: lineError, parsedLines } = parsePurchaseLines(form.lines)
  if (lineError) {
    return { error: lineError, parsedLines: [] }
  }

  if (form.paymentTerm !== 'credit') {
    return { error: null, parsedLines }
  }

  if (!form.dueDate) {
    return { error: 'La fecha de vencimiento es obligatoria para compras a crédito.', parsedLines: [] }
  }

  const initialFloat = Number.parseFloat(form.initialPaidBs || '0')
  if (Number.isNaN(initialFloat) || initialFloat < 0) {
    return { error: 'El abono inicial no es válido.', parsedLines: [] }
  }

  return { error: null, initialPaidCents: Math.round(initialFloat * 100), parsedLines }
}

function PurchasesTabBar({
  activeTab,
  purchasesCount,
  overdueCount,
  suppliersCount,
  onTabChange,
}: {
  activeTab: Tab
  purchasesCount: number
  overdueCount: number
  suppliersCount: number
  onTabChange: (tab: Tab) => void
}) {
  return (
    <div className="mb-6 flex border-b border-stone-200" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'purchases'}
        onClick={() => onTabChange('purchases')}
        className={`min-h-[44px] flex-1 py-3 text-center text-sm font-semibold transition ${
          activeTab === 'purchases'
            ? 'border-b-2 border-stone-900 text-stone-900 font-bold'
            : 'text-stone-500 hover:text-stone-800'
        }`}
        data-testid="tab-purchases"
      >
        📦 Compras ({purchasesCount})
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'credits'}
        onClick={() => onTabChange('credits')}
        className={`min-h-[44px] flex-1 py-3 text-center text-sm font-semibold transition ${
          activeTab === 'credits'
            ? 'border-b-2 border-stone-900 text-stone-900 font-bold'
            : 'text-stone-500 hover:text-stone-800'
        }`}
        data-testid="tab-credits"
      >
        ⏳ Créditos y Abonos
        {overdueCount > 0 && (
          <span className="ml-1.5 rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">
            {overdueCount}
          </span>
        )}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'suppliers'}
        onClick={() => onTabChange('suppliers')}
        className={`min-h-[44px] flex-1 py-3 text-center text-sm font-semibold transition ${
          activeTab === 'suppliers'
            ? 'border-b-2 border-stone-900 text-stone-900 font-bold'
            : 'text-stone-500 hover:text-stone-800'
        }`}
        data-testid="tab-suppliers"
      >
        👥 Proveedores ({suppliersCount})
      </button>
    </div>
  )
}

function TabContent({
  activeTab,
  purchases,
  suppliers,
  products,
  filterSupplierId,
  creditItems,
  allPayments,
  onFilterChange,
  onOpenCreatePurchase,
  onOpenPaymentModal,
  onOpenCreateSupplier,
  onOpenEditSupplier,
}: {
  activeTab: Tab
  purchases: Purchase[]
  suppliers: Supplier[]
  products: Product[]
  filterSupplierId: string
  creditItems: CreditPurchaseSummary[]
  allPayments: SupplierPayment[]
  onFilterChange: (id: string) => void
  onOpenCreatePurchase: () => void
  onOpenPaymentModal: (c: CreditPurchaseSummary) => void
  onOpenCreateSupplier: () => void
  onOpenEditSupplier: (s: Supplier) => void
}) {
  if (activeTab === 'purchases') {
    return (
      <PurchasesTab
        purchases={purchases}
        suppliers={suppliers}
        products={products}
        filterSupplierId={filterSupplierId}
        onFilterChange={onFilterChange}
        onOpenCreatePurchase={onOpenCreatePurchase}
      />
    )
  }
  if (activeTab === 'credits') {
    return (
      <CreditsTab
        items={creditItems}
        allPayments={allPayments}
        onOpenPaymentModal={onOpenPaymentModal}
      />
    )
  }
  return (
    <SuppliersTab
      suppliers={suppliers}
      onOpenCreate={onOpenCreateSupplier}
      onOpenEdit={onOpenEditSupplier}
    />
  )
}

function FeedbackBanner({
  message,
  error,
}: {
  message: string | null
  error: AppError | null
}) {
  if (message) {
    return (
      <div
        className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900"
        data-testid="feedback-message"
      >
        ✓ {message}
      </div>
    )
  }
  if (error) {
    return (
      <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <strong>{error.what}</strong> {error.how}
      </div>
    )
  }
  return null
}

function ModalsHost({
  showSupplierModal,
  showPurchaseModal,
  selectedCreditForPayment,
  editingSupplier,
  supplierForm,
  purchaseForm,
  formError,
  purchaseTotalCents,
  suppliers,
  products,
  today,
  paymentAmountBs,
  paymentNote,
  onSupplierFormChange,
  onCloseSupplierModal,
  onSaveSupplier,
  onPurchaseFormChange,
  onClosePurchaseModal,
  onSavePurchase,
  onPaymentAmountChange,
  onPaymentNoteChange,
  onClosePaymentModal,
  onSavePayment,
}: {
  showSupplierModal: boolean
  showPurchaseModal: boolean
  selectedCreditForPayment: CreditPurchaseSummary | null
  editingSupplier: Supplier | null
  supplierForm: SupplierFormState
  purchaseForm: PurchaseFormState
  formError: string | null
  purchaseTotalCents: number
  suppliers: Supplier[]
  products: Product[]
  today: string
  paymentAmountBs: string
  paymentNote: string
  onSupplierFormChange: (form: SupplierFormState) => void
  onCloseSupplierModal: () => void
  onSaveSupplier: (e: React.FormEvent) => void
  onPurchaseFormChange: (form: PurchaseFormState) => void
  onClosePurchaseModal: () => void
  onSavePurchase: (e: React.FormEvent) => void
  onPaymentAmountChange: (v: string) => void
  onPaymentNoteChange: (v: string) => void
  onClosePaymentModal: () => void
  onSavePayment: (e: React.FormEvent) => void
}) {
  return (
    <>
      {showSupplierModal && (
        <SupplierModal
          editingSupplier={editingSupplier}
          form={supplierForm}
          formError={formError}
          onChange={onSupplierFormChange}
          onClose={onCloseSupplierModal}
          onSubmit={onSaveSupplier}
        />
      )}

      {showPurchaseModal && (
        <PurchaseModal
          suppliers={suppliers}
          products={products}
          form={purchaseForm}
          formError={formError}
          totalCents={purchaseTotalCents}
          onChange={onPurchaseFormChange}
          onAddLine={() => {
            const defaultProdId = products[0]?.id ?? ''
            onPurchaseFormChange({
              ...purchaseForm,
              lines: [
                ...purchaseForm.lines,
                {
                  productId: defaultProdId,
                  quantity: 1,
                  unitCostBs: '10',
                  expiryDate: today,
                  acceptExpired: false,
                },
              ],
            })
          }}
          onRemoveLine={(index) => {
            onPurchaseFormChange({
              ...purchaseForm,
              lines: purchaseForm.lines.filter((_, i) => i !== index),
            })
          }}
          onUpdateLine={(index, updates) => {
            const currentLine = purchaseForm.lines[index]
            if (!currentLine) return
            const newLines = [...purchaseForm.lines]
            newLines[index] = { ...currentLine, ...updates }
            onPurchaseFormChange({ ...purchaseForm, lines: newLines })
          }}
          onClose={onClosePurchaseModal}
          onSubmit={onSavePurchase}
        />
      )}

      {selectedCreditForPayment && (
        <PaymentModal
          credit={selectedCreditForPayment}
          amountBs={paymentAmountBs}
          note={paymentNote}
          formError={formError}
          onAmountChange={onPaymentAmountChange}
          onNoteChange={onPaymentNoteChange}
          onClose={onClosePaymentModal}
          onSubmit={onSavePayment}
        />
      )}
    </>
  )
}

export function PurchasesScreen({
  purchasesService,
  inventoryService,
  auth,
  today: initialToday,
  products: initialProducts,
  onBack,
}: PurchasesScreenProps) {
  const today = initialToday ?? todayInLaPaz()
  const canManage = auth ? auth.can('manage_purchases') : true
  const currentUserId = auth?.currentUser()?.id ?? 'default-user'

  const [activeTab, setActiveTab] = useState<Tab>('purchases')
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [allPayments, setAllPayments] = useState<SupplierPayment[]>([])
  const [products, setProducts] = useState<Product[]>(initialProducts ?? [])
  const [isLoading, setIsLoading] = useState(true)
  const [screenError, setScreenError] = useState<AppError | null>(null)
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null)

  // Modales
  const [showSupplierModal, setShowSupplierModal] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [supplierForm, setSupplierForm] = useState<SupplierFormState>({
    name: '',
    phone: '',
    orderChannel: 'WhatsApp',
    notes: '',
    active: true,
  })

  const [showPurchaseModal, setShowPurchaseModal] = useState(false)
  const [purchaseForm, setPurchaseForm] = useState<PurchaseFormState>({
    supplierId: '',
    paymentTerm: 'cash',
    dueDate: '',
    initialPaidBs: '0',
    notes: '',
    lines: [],
  })

  const [selectedCreditForPayment, setSelectedCreditForPayment] = useState<CreditPurchaseSummary | null>(null)
  const [paymentAmountBs, setPaymentAmountBs] = useState('')
  const [paymentNote, setPaymentNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [filterSupplierId, setFilterSupplierId] = useState<string>('all')

  const loadData = useCallback(async () => {
    try {
      const [loadedSuppliers, loadedPurchases, loadedPayments] = await Promise.all([
        purchasesService.listSuppliers(),
        purchasesService.listPurchases(),
        purchasesService.listSupplierPayments(),
      ])
      setSuppliers(loadedSuppliers)
      setPurchases(loadedPurchases)
      setAllPayments(loadedPayments)

      if (inventoryService && (!initialProducts || initialProducts.length === 0)) {
        const loadedProds = await inventoryService.listProducts()
        setProducts(loadedProds)
      }
    } catch {
      setScreenError({
        code: 'LOAD_ERROR',
        what: 'Error al cargar datos de compras.',
        why: 'No se pudieron recuperar los registros del almacenamiento.',
        how: 'Recarga la pantalla o verifica los datos locales.',
      })
    } finally {
      setIsLoading(false)
    }
  }, [initialProducts, inventoryService, purchasesService])

  useEffect(() => {
    if (!canManage) return
    let active = true

    void (async () => {
      await loadData()
      if (!active) return
    })()

    return () => {
      active = false
    }
  }, [canManage, loadData])

  const creditSummary: CreditAlertsSummary = analyzeCreditPurchases(purchases, today, suppliers)

  if (!canManage) {
    return <UnauthorizedCard onBack={onBack} />
  }

  function openCreateSupplier() {
    setEditingSupplier(null)
    setSupplierForm({
      name: '',
      phone: '',
      orderChannel: 'WhatsApp',
      notes: '',
      active: true,
    })
    setFormError(null)
    setShowSupplierModal(true)
  }

  function openEditSupplier(s: Supplier) {
    setEditingSupplier(s)
    setSupplierForm({
      name: s.name,
      phone: s.phone,
      orderChannel: s.orderChannel,
      notes: s.notes,
      active: s.active,
    })
    setFormError(null)
    setShowSupplierModal(true)
  }

  async function handleSaveSupplier(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)

    const res = editingSupplier
      ? await purchasesService.updateSupplier({
          id: editingSupplier.id,
          name: supplierForm.name,
          phone: supplierForm.phone,
          orderChannel: supplierForm.orderChannel,
          notes: supplierForm.notes,
          active: supplierForm.active,
        })
      : await purchasesService.createSupplier({
          name: supplierForm.name,
          phone: supplierForm.phone,
          orderChannel: supplierForm.orderChannel,
          notes: supplierForm.notes,
          active: supplierForm.active,
        })

    if (!res.ok) {
      setFormError(res.error.what)
      return
    }

    setFeedbackMessage(editingSupplier ? 'Proveedor actualizado exitosamente.' : 'Proveedor creado exitosamente.')
    setShowSupplierModal(false)
    await loadData()
    setTimeout(() => setFeedbackMessage(null), 3000)
  }

  function openCreatePurchase() {
    const activeSuppliers = suppliers.filter((s) => s.active)
    const defaultSupId = activeSuppliers[0]?.id ?? ''
    const defaultProdId = products[0]?.id ?? ''

    setPurchaseForm({
      supplierId: defaultSupId,
      paymentTerm: 'cash',
      dueDate: '',
      initialPaidBs: '0',
      notes: '',
      lines: defaultProdId
        ? [
            {
              productId: defaultProdId,
              quantity: 1,
              unitCostBs: '10',
              expiryDate: today,
              acceptExpired: false,
            },
          ]
        : [],
    })
    setFormError(null)
    setShowPurchaseModal(true)
  }

  const purchaseTotalCents = purchaseForm.lines.reduce((sum, line) => {
    const parsedCost = Math.round(Number.parseFloat(line.unitCostBs || '0') * 100)
    return sum + (line.quantity > 0 ? line.quantity * parsedCost : 0)
  }, 0)

  async function handleSavePurchase(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)

    const submission = validatePurchaseSubmission(purchaseForm)
    if (submission.error) {
      setFormError(submission.error)
      return
    }

    const res = await purchasesService.registerPurchase({
      supplierId: purchaseForm.supplierId,
      paymentTerm: purchaseForm.paymentTerm,
      dueDate: purchaseForm.paymentTerm === 'credit' ? purchaseForm.dueDate : undefined,
      initialPaidCents: submission.initialPaidCents,
      notes: purchaseForm.notes,
      lines: submission.parsedLines,
      userId: currentUserId,
    })

    if (!res.ok) {
      setFormError(res.error.what)
      return
    }

    setShowPurchaseModal(false)
    setFeedbackMessage('Compra registrada y lotes ingresados al inventario.')
    await loadData()
    setTimeout(() => setFeedbackMessage(null), 3000)
  }

  async function handleSavePayment(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (!selectedCreditForPayment) return

    const amountFloat = Number.parseFloat(paymentAmountBs)
    if (Number.isNaN(amountFloat) || amountFloat <= 0) {
      setFormError('Ingresa un monto válido mayor a Bs 0.')
      return
    }

    const amountCents = Math.round(amountFloat * 100)
    if (amountCents > selectedCreditForPayment.balanceCents) {
      setFormError(
        `El monto supera el saldo pendiente de ${formatBs(selectedCreditForPayment.balanceCents)}.`,
      )
      return
    }

    const res = await purchasesService.registerSupplierPayment({
      purchaseId: selectedCreditForPayment.purchaseId,
      amountCents,
      note: paymentNote,
      userId: currentUserId,
    })

    if (!res.ok) {
      setFormError(res.error.what)
      return
    }

    setSelectedCreditForPayment(null)
    setFeedbackMessage('Abono registrado correctamente.')
    await loadData()
    setTimeout(() => setFeedbackMessage(null), 3000)
  }

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6" data-testid="purchases-screen">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            Compras y Proveedores
          </h1>
          <p className="text-sm text-stone-600">
            Registro de mercadería, directorio de proveedores y control de créditos
          </p>
        </div>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] self-start rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 shadow-sm transition hover:bg-stone-50"
          >
            ← Volver
          </button>
        )}
      </header>

      <CreditKpiCards summary={creditSummary} />

      <FeedbackBanner message={feedbackMessage} error={screenError} />

      <PurchasesTabBar
        activeTab={activeTab}
        purchasesCount={purchases.length}
        overdueCount={creditSummary.overdueCount}
        suppliersCount={suppliers.length}
        onTabChange={setActiveTab}
      />

      {isLoading ? (
        <div className="py-12 text-center text-stone-500" data-testid="loading-indicator">
          Cargando información...
        </div>
      ) : (
        <TabContent
          activeTab={activeTab}
          purchases={purchases}
          suppliers={suppliers}
          products={products}
          filterSupplierId={filterSupplierId}
          creditItems={creditSummary.items}
          allPayments={allPayments}
          onFilterChange={setFilterSupplierId}
          onOpenCreatePurchase={openCreatePurchase}
          onOpenPaymentModal={(c) => {
            setSelectedCreditForPayment(c)
            setPaymentAmountBs('')
            setPaymentNote('')
            setFormError(null)
          }}
          onOpenCreateSupplier={openCreateSupplier}
          onOpenEditSupplier={openEditSupplier}
        />
      )}

      <ModalsHost
        showSupplierModal={showSupplierModal}
        showPurchaseModal={showPurchaseModal}
        selectedCreditForPayment={selectedCreditForPayment}
        editingSupplier={editingSupplier}
        supplierForm={supplierForm}
        purchaseForm={purchaseForm}
        formError={formError}
        purchaseTotalCents={purchaseTotalCents}
        suppliers={suppliers}
        products={products}
        today={today}
        paymentAmountBs={paymentAmountBs}
        paymentNote={paymentNote}
        onSupplierFormChange={setSupplierForm}
        onCloseSupplierModal={() => setShowSupplierModal(false)}
        onSaveSupplier={handleSaveSupplier}
        onPurchaseFormChange={setPurchaseForm}
        onClosePurchaseModal={() => setShowPurchaseModal(false)}
        onSavePurchase={handleSavePurchase}
        onPaymentAmountChange={setPaymentAmountBs}
        onPaymentNoteChange={setPaymentNote}
        onClosePaymentModal={() => setSelectedCreditForPayment(null)}
        onSavePayment={handleSavePayment}
      />
    </div>
  )
}
