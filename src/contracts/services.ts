// Servicios que los módulos usan entre sí (docs/CONTRATOS.md).
import type { Cents, Id, IsoDate, IsoDateTime, Result } from './common'
import type {
  CashExpense,
  CashSession,
  Category,
  Combo,
  ComboComponent,
  Lot,
  Product,
  ProductImage,
  ProductPresentation,
  Purchase,
  PurchasePaymentTerm,
  Role,
  Sale,
  StockMovement,
  Supplier,
  SupplierPayment,
  UserInfo,
  WasteReason,
} from './entities'

/** Acciones que el sistema puede permitir u ocultar según el rol. */
export type Action =
  | 'sell'
  | 'view_stock'
  | 'open_own_cash'
  | 'view_costs'
  | 'edit_prices'
  | 'adjust_stock'
  | 'manage_sellers'
  | 'view_reports'
  | 'make_backup'
  | 'receive_lot'
  | 'edit_lots'
  | 'register_waste'
  | 'manage_categories'
  | 'manage_products'
  | 'manage_purchases'
  | 'change_own_password'

export interface AuthService {
  currentUser(): UserInfo | null
  login(name: string, password: string): Promise<Result<UserInfo>>
  logout(): void
  lock(): void
  can(action: Action): boolean
  createSeller(name: string, password: string): Promise<Result<UserInfo>>
  setSellerActive(id: Id, active: boolean): Promise<Result<UserInfo>>
  resetSellerPassword(id: Id, newPassword: string): Promise<Result<void>>
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<Result<void>>
  listSellers(): Promise<UserInfo[]>
}

export type LotAllocation = { lotId: Id; quantity: number; unitCostCents: Cents }
export type ProductView = Omit<Product, 'costCents'> & { costCents: Cents | null }
export type LotView = Omit<Lot, 'unitCostCents'> & { unitCostCents: Cents | null }

/**
 * Alerta de vencimiento. El costo unitario es `null` cuando quien consulta es
 * Vendedor, para no exponer márgenes (RF-SEG-02).
 */
export type ExpiringLot = {
  lotId: Id
  productId: Id
  productName: string
  expiryDate: IsoDate
  daysLeft: number
  unitCostCents: Cents | null
}

export type ComboAvailability = { comboId: Id; availableQuantity: number }

export interface InventoryService {
  getStock(productId: Id, today: IsoDate): Promise<number>
  allocateForSale(productId: Id, quantity: number, today: IsoDate): Promise<Result<LotAllocation[]>>
  listExpiringLots(
    today: IsoDate,
    /** @deprecated El permiso se determina con AuthService y este valor se ignora. */
    viewerRole: Role,
  ): Promise<ExpiringLot[]>

  listCategories(): Promise<Category[]>
  createCategory(input: { name: string; expiryAlertDays: number }): Promise<Result<Category>>
  updateCategory(input: {
    id: Id
    name?: string
    expiryAlertDays?: number
  }): Promise<Result<Category>>
  /** Solo si la categoría no tiene productos asociados. */
  deleteCategory(id: Id): Promise<Result<void>>

  listProducts(): Promise<ProductView[]>
  listPresentations(productId?: Id): Promise<ProductPresentation[]>
  createPresentation(input: Omit<ProductPresentation, 'id' | 'active'>): Promise<Result<ProductPresentation>>
  updatePresentation(input: {
    id: Id
    name?: string
    unitsPerPresentation?: number
    priceCents?: Cents
    active?: boolean
  }): Promise<Result<ProductPresentation>>
  listCombos(): Promise<Combo[]>
  createCombo(input: Omit<Combo, 'id' | 'active'>): Promise<Result<Combo>>
  updateCombo(input: {
    id: Id
    name?: string
    priceCents?: Cents
    components?: ComboComponent[]
    active?: boolean
  }): Promise<Result<Combo>>
  /** Solo si el combo nunca se vendió. */
  deleteCombo(id: Id): Promise<Result<void>>
  getComboAvailability(comboId: Id, today: IsoDate): Promise<Result<ComboAvailability>>
  /** Vendedor y Dueño pueden leer la imagen de un producto. */
  getProductImage(productId: Id): Promise<ProductImage | null>
  /** Solo el Dueño guarda una imagen JPEG optimizada para el catálogo. */
  saveProductImage(input: { productId: Id; dataBase64: string }): Promise<Result<ProductImage>>
  /** Solo el Dueño quita la imagen de un producto. */
  removeProductImage(productId: Id): Promise<Result<void>>
  listLots(productId?: Id): Promise<LotView[]>
  /** Cantidad de unidades de un lote vendidas dentro de presentaciones o combos (RF-INV-10). */
  getLotPresentationComboSoldUnits(lotId: Id): Promise<number>
  /** Corrige costo y vencimiento; nunca cambia producto ni cantidad (RF-INV-10). Solo Dueño. */
  editLot(input: { lotId: Id; unitCostCents: Cents; expiryDate: IsoDate }): Promise<Result<Lot>>
  listMovements(filter?: {
    productId?: Id
    from?: IsoDateTime
    to?: IsoDateTime
  }): Promise<StockMovement[]>
  createProduct(input: {
    name: string
    categoryId: Id
    priceCents: Cents
    costCents: Cents
    minStock: number
    isFavorite: boolean
    active: boolean
  }): Promise<Result<Product>>
  updateProduct(input: {
    id: Id
    name?: string
    categoryId?: Id
    priceCents?: Cents
    costCents?: Cents
    minStock?: number
    isFavorite?: boolean
    active?: boolean
  }): Promise<Result<Product>>
  /** Si el producto ya tiene movimientos, se desactiva en vez de borrarse. */
  deleteProduct(id: Id): Promise<Result<void>>

  /** `lossCents` se calcula como quantity * unitCostCents del lote. */
  registerWaste(input: {
    lotId: Id
    quantity: number
    reason: WasteReason
    userId: Id
  }): Promise<Result<StockMovement>>
  receiveLot(input: {
    productId: Id
    quantity: number
    expiryDate: IsoDate
    unitCostCents: Cents
    userId: Id
    /** Confirma explícitamente el ingreso de un lote ya vencido (RF-INV-02). */
    acceptExpired?: boolean
  }): Promise<Result<Lot>>
  adjustStock(input: {
    lotId: Id
    delta: number
    reason: string
    userId: Id
  }): Promise<Result<StockMovement>>
}

export type CashSessionSummary = {
  session: CashSession
  cashSalesCents: Cents
  qrSalesCents: Cents
  totalSalesCents: Cents
  expensesCents: Cents
  expectedCashCents: Cents
}

export interface CashService {
  getOpenSession(sellerId: Id): Promise<CashSession | null>
  openSession(sellerId: Id, openingFloatCents: Cents): Promise<Result<CashSession>>
  addExpense(input: {
    cashSessionId: Id
    amountCents: Cents
    description: string
  }): Promise<Result<CashExpense>>
  listExpenses(cashSessionId: Id): Promise<CashExpense[]>
  getSessionSummary(cashSessionId: Id): Promise<Result<CashSessionSummary>>
  closeSession(input: {
    cashSessionId: Id
    countedCents: Cents
    explanation?: string
  }): Promise<Result<CashSession>>
}

export type NewPayment =
  | { type: 'cash'; receivedCents: Cents }
  | { type: 'qr'; receiptConfirmed: true }

export type NewSaleLine =
  | { type?: 'product'; productId: Id; quantity: number }
  | { type: 'presentation'; presentationId: Id; quantity: number }
  | { type: 'combo'; comboId: Id; quantity: number }

export type NewSale = {
  /** Clave de idempotencia. Si la venta ya existe, registerSale no la duplica. */
  id: Id
  sellerId: Id
  lines: NewSaleLine[]
  payment: NewPayment
}

export interface SalesService {
  /**
   * Asigna lotes con InventoryService.allocateForSale, crea los StockMovement de
   * tipo 'sale' y guarda la venta en una sola transacción.
   */
  registerSale(sale: NewSale, today: IsoDate): Promise<Result<Sale>>
  listSales(filter?: {
    cashSessionId?: Id
    from?: IsoDateTime
    to?: IsoDateTime
  }): Promise<Sale[]>
}

export interface BackupService {
  exportBackup(): Promise<Blob>
  importBackup(file: File): Promise<Result<{ restoredTables: number; usersNeedingPassword: number }>>
}

type NewPurchaseLineBase = {
  productId: Id
  expiryDate: IsoDate
  acceptExpired?: boolean
}

/**
 * Línea de compra por unidad (cantidad y costo unitario) o por paquete
 * (presentación, cantidad de paquetes y precio de cada paquete). RF-COM-08.
 */
export type NewPurchaseLine = NewPurchaseLineBase &
  (
    | { presentationId?: undefined; quantity: number; unitCostCents: Cents }
    | { presentationId: Id; packageQuantity: number; packagePriceCents: Cents }
  )

export type NewPurchase = {
  id?: Id
  supplierId: Id
  paymentTerm: PurchasePaymentTerm
  dueDate?: IsoDate
  initialPaidCents?: Cents
  notes?: string
  lines: NewPurchaseLine[]
  userId: Id
}

export interface PurchasesService {
  listSuppliers(): Promise<Supplier[]>
  createSupplier(input: {
    name: string
    phone: string
    orderChannel: string
    notes?: string
    active?: boolean
  }): Promise<Result<Supplier>>
  updateSupplier(input: {
    id: Id
    name?: string
    phone?: string
    orderChannel?: string
    notes?: string
    active?: boolean
  }): Promise<Result<Supplier>>
  listPurchases(supplierId?: Id): Promise<Purchase[]>
  registerPurchase(input: NewPurchase): Promise<Result<Purchase>>
  listSupplierPayments(purchaseId?: Id): Promise<SupplierPayment[]>
  registerSupplierPayment(input: {
    id?: Id
    purchaseId: Id
    amountCents: Cents
    note?: string
    userId: Id
  }): Promise<Result<SupplierPayment>>
}

export type DailyShiftReport = {
  sessionId: Id
  sellerId: Id
  sellerName: string
  openedAt: IsoDateTime
  closedAt?: IsoDateTime
  openingFloatCents: Cents
  cashSalesCents: Cents
  qrSalesCents: Cents
  totalSalesCents: Cents
  expensesCents: Cents
  expectedCashCents: Cents
  countedCents?: Cents
  differenceCents?: Cents
}

export type ProductProfitReport = {
  productId: Id
  productName: string
  unitsSold: number
  revenueCents: Cents
  costCents: Cents
  profitCents: Cents
  marginPercent: number
}

export type WasteReportEntry = {
  movementId: Id
  productId: Id
  productName: string
  lotId: Id
  quantity: number
  reason: WasteReason
  lossCents: Cents
  occurredAt: IsoDateTime
}

export type WasteAndExpiryReport = {
  wastes: WasteReportEntry[]
  totalWasteLossCents: Cents
  expiringLots: ExpiringLot[]
}

export interface ReportsService {
  getDailyShiftSummary(date: IsoDate): Promise<Result<DailyShiftReport[]>>
  getProductProfits(from: IsoDate, to: IsoDate): Promise<Result<ProductProfitReport[]>>
  getWasteAndExpiryReport(
    from: IsoDate,
    to: IsoDate,
    today: IsoDate,
  ): Promise<Result<WasteAndExpiryReport>>
}
