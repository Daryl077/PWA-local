// Servicios que los módulos usan entre sí (docs/CONTRATOS.md).
import type { Cents, Id, IsoDate, IsoDateTime, Result } from './common'
import type {
  CashExpense,
  CashSession,
  Customer,
  CustomerPayment,
  Category,
  Lot,
  Product,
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
  listLots(productId?: Id): Promise<LotView[]>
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
  creditSalesCents: Cents
  customerPaymentsCashCents: Cents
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
  | { type: 'credit'; customerId: Id }

export type NewSale = {
  /** Clave de idempotencia. Si la venta ya existe, registerSale no la duplica. */
  id: Id
  sellerId: Id
  lines: Array<{ productId: Id; quantity: number }>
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

/** Vista reducida para POS: no expone teléfono ni límite total del cliente. */
export type CustomerOption = { id: Id; name: string; availableCreditCents: Cents }

/** Saldo pendiente de un cliente separado por días desde el vencimiento. */
export type CustomerReceivable = {
  customerId: Id
  customerName: string
  outstandingCents: Cents
  aging: {
    days0To30Cents: Cents
    days31To60Cents: Cents
    days61To90Cents: Cents
    over90DaysCents: Cents
  }
}

export type NewCustomerPayment =
  | { customerId: Id; amountCents: Cents; method: 'cash' }
  | { customerId: Id; amountCents: Cents; method: 'qr'; receiptConfirmed: true }

export interface CustomersService {
  /** Solo el Dueño (`manage_purchases`) recibe las fichas completas. */
  listCustomers(): Promise<Customer[]>
  /** Dueño y Vendedor (`view_stock`) consultan solo nombre y crédito disponible. */
  listCustomerOptions(): Promise<CustomerOption[]>
  createCustomer(input: {
    name: string
    phone: string
    creditLimitCents: Cents
    creditDays?: number
    active?: boolean
  }): Promise<Result<Customer>>
  updateCustomer(input: {
    id: Id
    name?: string
    phone?: string
    creditLimitCents?: Cents
    creditDays?: number
    active?: boolean
  }): Promise<Result<Customer>>
  /** El Vendedor y el Dueño pueden registrar abonos con el permiso `sell`. */
  registerPayment(input: NewCustomerPayment): Promise<Result<CustomerPayment>>
}

export interface BackupService {
  exportBackup(): Promise<Blob>
  importBackup(file: File): Promise<Result<{ restoredTables: number; usersNeedingPassword: number }>>
}

export type NewPurchaseLine = {
  productId: Id
  quantity: number
  expiryDate: IsoDate
  unitCostCents: Cents
  acceptExpired?: boolean
}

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
  /** Solo el Dueño (`view_reports`) consulta los saldos por antigüedad. */
  getReceivables(today: IsoDate): Promise<Result<CustomerReceivable[]>>
}
