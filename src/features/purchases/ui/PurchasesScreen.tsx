import { useCallback, useEffect, useState } from 'react'
import type { AppError, Cents, Id, IsoDate } from '../../../contracts/common'
import type { ProductPresentation, Purchase, Supplier, SupplierPayment } from '../../../contracts/entities'
import type { AuthService, InventoryService, NewPurchaseLine, ProductView, PurchasesService } from '../../../contracts/services'
import { todayInLaPaz } from '../../../shared/dates'
import {
  analyzeCreditPurchases,
  type CreditAlertsSummary,
  type CreditPurchaseSummary,
} from '../domain/credit-alerts'
import { calculatePackagePricing } from '../domain/package-pricing'
import { CreditKpiCards } from './CreditKpiCards'
import { CreditsTab } from './CreditsTab'
import { formatBs, parseBsToCents } from './format'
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
  products?: ProductView[]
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
  parsedLines: NewPurchaseLine[]
} {
  const parsedLines: NewPurchaseLine[] = []
  let index = 0
  for (const l of lines) {
    index += 1
    if (!l.expiryDate) {
      return { error: `Ingresa la fecha de vencimiento en la fila ${index}.`, parsedLines: [] }
    }
    const base = {
      productId: l.productId,
      expiryDate: l.expiryDate,
      acceptExpired: l.acceptExpired,
    }

    if (l.presentationId) {
      if (!Number.isInteger(l.packageQuantity) || l.packageQuantity <= 0) {
        return { error: `La cantidad de paquetes en la fila ${index} debe ser mayor a 0.`, parsedLines: [] }
      }
      const packagePriceCents = parseBsToCents(l.packagePriceBs)
      if (packagePriceCents === null) {
        return { error: `El precio por paquete en la fila ${index} no es válido.`, parsedLines: [] }
      }
      parsedLines.push({
        ...base,
        presentationId: l.presentationId,
        packageQuantity: l.packageQuantity,
        packagePriceCents,
      })
      continue
    }

    const unitCostCents = parseBsToCents(l.unitCostBs)
    if (unitCostCents === null) {
      return { error: `El costo en la fila ${index} no es válido.`, parsedLines: [] }
    }
    if (l.quantity <= 0) {
      return { error: `La cantidad en la fila ${index} debe ser mayor a 0.`, parsedLines: [] }
    }
    parsedLines.push({
      ...base,
      quantity: l.quantity,
      unitCostCents,
    })
  }
  return { error: null, parsedLines }
}

function validatePurchaseSubmission(form: PurchaseFormState): {
  error: string | null
  initialPaidCents?: Cents
  parsedLines: NewPurchaseLine[]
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

  const initialPaidCents = parseBsToCents(form.initialPaidBs || '0')
  if (initialPaidCents === null) {
    return { error: 'El abono inicial no es válido.', parsedLines: [] }
  }

  return { error: null, initialPaidCents, parsedLines }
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
        <span className="inline-flex items-center justify-center gap-2">
          <svg className="size-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l2.2 11.2a2 2 0 002 1.6h8.9a2 2 0 001.9-1.4L22 8H6m5 14a1 1 0 100-2 1 1 0 000 2zm7 0a1 1 0 100-2 1 1 0 000 2z" />
          </svg>
          Compras ({purchasesCount})
        </span>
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
  products: ProductView[]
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
  presentations,
  today,
  paymentAmountBs,
  paymentNote,
  onSupplierFormChange,
  onCloseSupplierModal,
  onSaveSupplier,
  onPurchaseFormChange,
  onClosePurchaseModal,
  onSavePurchase,
  isSavingPurchase,
  onPaymentAmountChange,
  onPaymentNoteChange,
  onClosePaymentModal,
  onSavePayment,
  isSavingPayment,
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
  products: ProductView[]
  presentations: ProductPresentation[]
  today: string
  paymentAmountBs: string
  paymentNote: string
  onSupplierFormChange: (form: SupplierFormState) => void
  onCloseSupplierModal: () => void
  onSaveSupplier: (e: React.FormEvent) => void
  onPurchaseFormChange: (form: PurchaseFormState) => void
  onClosePurchaseModal: () => void
  onSavePurchase: (e: React.FormEvent) => void
  isSavingPurchase: boolean
  onPaymentAmountChange: (v: string) => void
  onPaymentNoteChange: (v: string) => void
  onClosePaymentModal: () => void
  onSavePayment: (e: React.FormEvent) => void
  isSavingPayment: boolean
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
          presentations={presentations}
          form={purchaseForm}
          formError={formError}
          isSaving={isSavingPurchase}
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
                  presentationId: '',
                  quantity: 1,
                  unitCostBs: '10',
                  packageQuantity: 1,
                  packagePriceBs: '',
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
          isSaving={isSavingPayment}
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
  const canManage = Boolean(auth?.can('manage_purchases'))
  const currentUserId = auth?.currentUser()?.id ?? 'default-user'

  const [activeTab, setActiveTab] = useState<Tab>('purchases')
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [allPayments, setAllPayments] = useState<SupplierPayment[]>([])
  const [products, setProducts] = useState<ProductView[]>(initialProducts ?? [])
  const [presentations, setPresentations] = useState<ProductPresentation[]>([])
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
    id: '',
    supplierId: '',
    paymentTerm: 'cash',
    dueDate: '',
    initialPaidBs: '0',
    notes: '',
    lines: [],
  })

  const [selectedCreditForPayment, setSelectedCreditForPayment] = useState<CreditPurchaseSummary | null>(null)
  const [paymentRequestId, setPaymentRequestId] = useState<Id>('')
  const [isSavingPurchase, setIsSavingPurchase] = useState(false)
  const [isSavingPayment, setIsSavingPayment] = useState(false)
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

      if (inventoryService) {
        const loadedPresentations = await inventoryService.listPresentations()
        setPresentations(loadedPresentations)

        if (!initialProducts || initialProducts.length === 0) {
          const loadedProds = await inventoryService.listProducts()
          setProducts(loadedProds)
        }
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
      id: globalThis.crypto.randomUUID(),
      supplierId: defaultSupId,
      paymentTerm: 'cash',
      dueDate: '',
      initialPaidBs: '0',
      notes: '',
      lines: defaultProdId
        ? [
            {
              productId: defaultProdId,
              presentationId: '',
              quantity: 1,
              unitCostBs: '10',
              packageQuantity: 1,
              packagePriceBs: '',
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
    if (line.presentationId) {
      const presentation = presentations.find(
        (item) => item.id === line.presentationId && item.productId === line.productId,
      )
      const packagePriceCents = parseBsToCents(line.packagePriceBs)
      if (!presentation || packagePriceCents === null) return sum
      const pricing = calculatePackagePricing({
        packageQuantity: line.packageQuantity,
        packagePriceCents,
        unitsPerPresentation: presentation.unitsPerPresentation,
      })
      return pricing.ok ? sum + pricing.value.lineTotalCents : sum
    }

    const unitCostCents = parseBsToCents(line.unitCostBs)
    if (unitCostCents === null || line.quantity <= 0) return sum
    return sum + line.quantity * unitCostCents
  }, 0)

  async function handleSavePurchase(e: React.FormEvent) {
    e.preventDefault()
    if (isSavingPurchase) return
    setFormError(null)

    const submission = validatePurchaseSubmission(purchaseForm)
    if (submission.error) {
      setFormError(submission.error)
      return
    }

    setIsSavingPurchase(true)
    try {
      const res = await purchasesService.registerPurchase({
        id: purchaseForm.id,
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
    } finally {
      setIsSavingPurchase(false)
    }
  }

  async function handleSavePayment(e: React.FormEvent) {
    e.preventDefault()
    if (isSavingPayment) return
    setFormError(null)
    if (!selectedCreditForPayment) return

    const amountCents = parseBsToCents(paymentAmountBs)
    if (amountCents === null || amountCents <= 0) {
      setFormError('Ingresa un monto válido mayor a Bs 0.')
      return
    }

    if (amountCents > selectedCreditForPayment.balanceCents) {
      setFormError(
        `El monto supera el saldo pendiente de ${formatBs(selectedCreditForPayment.balanceCents)}.`,
      )
      return
    }

    setIsSavingPayment(true)
    try {
      const res = await purchasesService.registerSupplierPayment({
        id: paymentRequestId,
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
    } finally {
      setIsSavingPayment(false)
    }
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
            setPaymentRequestId(globalThis.crypto.randomUUID())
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
        presentations={presentations}
        today={today}
        paymentAmountBs={paymentAmountBs}
        paymentNote={paymentNote}
        onSupplierFormChange={setSupplierForm}
        onCloseSupplierModal={() => setShowSupplierModal(false)}
        onSaveSupplier={handleSaveSupplier}
        onPurchaseFormChange={setPurchaseForm}
        onClosePurchaseModal={() => setShowPurchaseModal(false)}
        onSavePurchase={handleSavePurchase}
        isSavingPurchase={isSavingPurchase}
        onPaymentAmountChange={setPaymentAmountBs}
        onPaymentNoteChange={setPaymentNote}
        onClosePaymentModal={() => setSelectedCreditForPayment(null)}
        onSavePayment={handleSavePayment}
        isSavingPayment={isSavingPayment}
      />
    </div>
  )
}
