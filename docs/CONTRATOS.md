# CONTRATOS.md - Acuerdo entre módulos

Este archivo es el acuerdo entre las dos personas. Cada módulo se desarrolla contra estos contratos, y el código vive en `src/contracts/`. Lo que está aquí se escribe en TypeScript tal cual, y cualquier cambio necesita el acuerdo de ambas personas.

## Reglas
- Un módulo usa a otro solo por su servicio de este archivo, nunca por sus archivos internos.
- Cada servicio tiene un `fake.ts` en memoria. Los módulos que dependen de él se prueban con el fake mientras la versión real no existe.
- Un cambio de contrato va en un PR aparte, que solo toca `docs/CONTRATOS.md`, `src/contracts/` y los fakes afectados.
- Las funciones reciben la fecha de hoy (`today`) como parámetro. No llaman a `Date.now()`.
- Los servicios devuelven `Result` en vez de lanzar errores por casos del negocio (stock insuficiente, caja ya abierta).

## Tipos base
```ts
type Id = string;          // UUID creado con crypto.randomUUID()
type Cents = number;       // entero, centavos de boliviano
type IsoDate = string;     // 'YYYY-MM-DD' (vencimientos)
type IsoDateTime = string; // ISO 8601 en UTC

type AppError = { code: string; what: string; why: string; how: string };
type Result<T> = { ok: true; value: T } | { ok: false; error: AppError };
```

## Entidades
```ts
type Role = 'owner' | 'seller';
type UserInfo = { id: Id; name: string; role: Role; active: boolean };
// Solo lo usa el módulo auth y el almacenamiento:
type UserRecord = UserInfo & { passwordHash: string };

type Category = { id: Id; name: string; expiryAlertDays: number };
type Product = {
  id: Id; name: string; categoryId: Id;
  priceCents: Cents; costCents: Cents;
  minStock: number; isFavorite: boolean; active: boolean;
};
type Lot = { id: Id; productId: Id; expiryDate: IsoDate; unitCostCents: Cents; receivedAt: IsoDateTime };

type WasteReason = 'expired' | 'broken' | 'other';
type MovementBase = { id: Id; productId: Id; lotId: Id; occurredAt: IsoDateTime; userId: Id };
type StockMovement =
  | (MovementBase & { type: 'receipt'; quantity: number })
  | (MovementBase & { type: 'sale'; quantity: number; saleId: Id })
  | (MovementBase & { type: 'waste'; quantity: number; reason: WasteReason; lossCents: Cents })
  | (MovementBase & { type: 'adjustment'; delta: number; reason: string });

type ProductPresentation = { id: Id; productId: Id; name: string; unitsPerPresentation: number; priceCents: Cents; active: boolean };
type ComboComponent = { productId: Id; quantity: number };
type ComboSaleComponent = ComboComponent & { normalUnitPriceCents?: Cents };
type Combo = { id: Id; name: string; priceCents: Cents; active: boolean; components: ComboComponent[] };
type ProductImage = { id: Id; productId: Id; mimeType: 'image/jpeg'; dataBase64: string; createdAt: IsoDateTime };

type Payment =
  | { type: 'cash'; receivedCents: Cents; changeCents: Cents }
  | { type: 'qr'; receiptConfirmed: true };
type ProductSaleLine = { type: 'product'; productId: Id; lotId: Id; quantity: number; unitPriceCents: Cents; unitCostCents: Cents; stockMovementIds: Id[] };
type PresentationSaleLine = { type: 'presentation'; presentationId: Id; productId: Id; quantity: number; unitsPerPresentation: number; unitPriceCents: Cents; stockMovementIds: Id[] };
type ComboSaleLine = { type: 'combo'; comboId: Id; quantity: number; unitPriceCents: Cents; components: ComboSaleComponent[]; stockMovementIds: Id[] };
type SaleLine = ProductSaleLine | PresentationSaleLine | ComboSaleLine;
type Sale = {
  id: Id; cashSessionId: Id; sellerId: Id;
  lines: SaleLine[]; totalCents: Cents; payment: Payment; createdAt: IsoDateTime;
};

// Si differenceCents !== 0, explanation es obligatoria
type CashClosing = { countedCents: Cents; expectedCents: Cents; differenceCents: Cents; explanation: string };
type CashSession = {
  id: Id; sellerId: Id; openedAt: IsoDateTime; openingFloatCents: Cents;
  closedAt?: IsoDateTime; closing?: CashClosing;
};
type CashExpense = { id: Id; cashSessionId: Id; amountCents: Cents; description: string; createdAt: IsoDateTime };

type Setting = { id: Id; value: unknown };

type Supplier = {
  id: Id; name: string; phone: string; orderChannel: string; notes: string; active: boolean;
};
type PurchasePaymentTerm = 'cash' | 'credit';
type PurchaseLine = {
  productId: Id; lotId: Id; quantity: number; unitCostCents: Cents;
  // Total exacto pagado por la línea. `Purchase.totalCents` es la suma de estos importes.
  lineTotalCents: Cents; expiryDate: IsoDate;
  // Instantánea de la presentación cuando la línea se compró por paquete (RF-COM-08).
  presentationId?: Id; presentationName?: string;
  packageQuantity?: number; unitsPerPresentation?: number;
};
type Purchase = {
  id: Id; supplierId: Id; paymentTerm: PurchasePaymentTerm;
  dueDate?: IsoDate; lines: PurchaseLine[]; totalCents: Cents; paidCents: Cents;
  notes: string; userId: Id; createdAt: IsoDateTime;
};
type SupplierPayment = {
  id: Id; purchaseId: Id; supplierId: Id;
  amountCents: Cents; note: string; userId: Id; paidAt: IsoDateTime;
};
```

## Servicios
```ts
// Fase 1. Módulo auth
type Action =
  | 'sell' | 'view_stock' | 'open_own_cash'
  | 'view_costs' | 'edit_prices' | 'adjust_stock' | 'manage_sellers'
  | 'view_reports' | 'make_backup' | 'receive_lot' | 'edit_lots' | 'register_waste'
  | 'manage_categories' | 'manage_products' | 'manage_purchases'
  | 'change_own_password';

interface AuthService {
  currentUser(): UserInfo | null;
  login(name: string, password: string): Promise<Result<UserInfo>>;
  logout(): void;
  lock(): void;
  can(action: Action): boolean;
  createSeller(name: string, password: string): Promise<Result<UserInfo>>;
  setSellerActive(id: Id, active: boolean): Promise<Result<UserInfo>>;
  resetSellerPassword(id: Id, newPassword: string): Promise<Result<void>>;
  changeOwnPassword(currentPassword: string, newPassword: string): Promise<Result<void>>;
  listSellers(): Promise<UserInfo[]>;
}

type LotAllocation = { lotId: Id; quantity: number; unitCostCents: Cents };
type ProductView = Omit<Product, 'costCents'> & { costCents: Cents | null };
type LotView = Omit<Lot, 'unitCostCents'> & { unitCostCents: Cents | null };
// El costo unitario es null cuando quien consulta es Vendedor.
type ExpiringLot = {
  lotId: Id; productId: Id; productName: string;
  expiryDate: IsoDate; daysLeft: number; unitCostCents: Cents | null;
};
type ComboAvailability = { comboId: Id; availableQuantity: number };

interface InventoryService {
  getStock(productId: Id, today: IsoDate): Promise<number>;
  allocateForSale(productId: Id, quantity: number, today: IsoDate): Promise<Result<LotAllocation[]>>;
  /** @deprecated El permiso se determina con AuthService; viewerRole se ignora. */
  listExpiringLots(today: IsoDate, viewerRole: Role): Promise<ExpiringLot[]>;

  listCategories(): Promise<Category[]>;
  createCategory(input: { name: string; expiryAlertDays: number }): Promise<Result<Category>>;
  updateCategory(input: { id: Id; name?: string; expiryAlertDays?: number }): Promise<Result<Category>>;
  // Solo si la categoría no tiene productos asociados.
  deleteCategory(id: Id): Promise<Result<void>>;

  listProducts(): Promise<ProductView[]>;
  listPresentations(productId?: Id): Promise<ProductPresentation[]>;
  createPresentation(input: Omit<ProductPresentation, 'id' | 'active'>): Promise<Result<ProductPresentation>>;
  updatePresentation(input: { id: Id; name?: string; unitsPerPresentation?: number; priceCents?: Cents; active?: boolean }): Promise<Result<ProductPresentation>>;
  listCombos(): Promise<Combo[]>;
  createCombo(input: Omit<Combo, 'id' | 'active'>): Promise<Result<Combo>>;
  updateCombo(input: { id: Id; name?: string; priceCents?: Cents; components?: ComboComponent[]; active?: boolean }): Promise<Result<Combo>>;
  // Solo si el combo nunca se vendió.
  deleteCombo(id: Id): Promise<Result<void>>;
  getComboAvailability(comboId: Id, today: IsoDate): Promise<Result<ComboAvailability>>;
  getProductImage(productId: Id): Promise<ProductImage | null>;
  saveProductImage(input: { productId: Id; dataBase64: string }): Promise<Result<ProductImage>>; // Solo Dueño
  removeProductImage(productId: Id): Promise<Result<void>>; // Solo Dueño
  listLots(productId?: Id): Promise<LotView[]>;
  listMovements(filter?: { productId?: Id; from?: IsoDateTime; to?: IsoDateTime }): Promise<StockMovement[]>;
  createProduct(input: {
    name: string; categoryId: Id; priceCents: Cents; costCents: Cents;
    minStock: number; isFavorite: boolean; active: boolean;
  }): Promise<Result<Product>>;
  updateProduct(input: {
    id: Id; name?: string; categoryId?: Id; priceCents?: Cents; costCents?: Cents;
    minStock?: number; isFavorite?: boolean; active?: boolean;
  }): Promise<Result<Product>>;
  // Si el producto ya tiene movimientos, se desactiva en vez de borrarse.
  deleteProduct(id: Id): Promise<Result<void>>;

  // La pérdida se calcula como quantity * unitCostCents del lote.
  registerWaste(input: { lotId: Id; quantity: number; reason: WasteReason; userId: Id }): Promise<Result<StockMovement>>;
  // acceptExpired confirma explícitamente el ingreso de un lote ya vencido.
  receiveLot(input: { productId: Id; quantity: number; expiryDate: IsoDate; unitCostCents: Cents; userId: Id; acceptExpired?: boolean }): Promise<Result<Lot>>;
  // Solo el Dueño. Cambia costo y vencimiento, nunca producto ni cantidad. Si el lote viene de una compra, corrige su línea y total en la misma transacción.
  editLot(input: { lotId: Id; unitCostCents: Cents; expiryDate: IsoDate }): Promise<Result<Lot>>;
  // Unidades vendidas de este lote por líneas de presentación o combo; no cuenta ventas por unidad.
  getLotPresentationComboSoldUnits(lotId: Id): Promise<number>;
  adjustStock(input: { lotId: Id; delta: number; reason: string; userId: Id }): Promise<Result<StockMovement>>;
}

type CashSessionSummary = {
  session: CashSession;
  cashSalesCents: Cents;
  qrSalesCents: Cents;
  totalSalesCents: Cents;
  expensesCents: Cents;
  expectedCashCents: Cents;
};

interface CashService {
  getOpenSession(sellerId: Id): Promise<CashSession | null>;
  openSession(sellerId: Id, openingFloatCents: Cents): Promise<Result<CashSession>>;
  addExpense(input: { cashSessionId: Id; amountCents: Cents; description: string }): Promise<Result<CashExpense>>;
  listExpenses(cashSessionId: Id): Promise<CashExpense[]>;
  getSessionSummary(cashSessionId: Id): Promise<Result<CashSessionSummary>>;
  closeSession(input: { cashSessionId: Id; countedCents: Cents; explanation?: string }): Promise<Result<CashSession>>;
}

type NewPayment =
  | { type: 'cash'; receivedCents: Cents }
  | { type: 'qr'; receiptConfirmed: true }
type NewSale = {
  id: Id; // Clave de idempotencia. Si ya existe, registerSale no la duplica y devuelve la existente.
  sellerId: Id;
  // `type: 'product'` se puede omitir para conservar los llamadores actuales.
  lines: Array<{ type?: 'product'; productId: Id; quantity: number } | { type: 'presentation'; presentationId: Id; quantity: number } | { type: 'combo'; comboId: Id; quantity: number }>;
  payment: NewPayment;
};

interface SalesService {
  // SalesService asigna lotes con InventoryService.allocateForSale, crea los StockMovement ('sale') y guarda la venta en una sola transacción.
  registerSale(sale: NewSale, today: IsoDate): Promise<Result<Sale>>;
  listSales(filter?: { cashSessionId?: Id; from?: IsoDateTime; to?: IsoDateTime }): Promise<Sale[]>;
}

interface BackupService {
  exportBackup(): Promise<Blob>;
  // `usersNeedingPassword` cuenta las cuentas restauradas sin contraseña que el Dueño debe restablecer.
  importBackup(file: File): Promise<Result<{ restoredTables: number; usersNeedingPassword: number }>>;
}

type NewPurchaseLine = {
  productId: Id; expiryDate: IsoDate; acceptExpired?: boolean;
} & (
  // Compra por unidad.
  | { presentationId?: undefined; quantity: number; unitCostCents: Cents }
  // Compra por paquete (RF-COM-08): se resuelve la presentación y las unidades.
  | { presentationId: Id; packageQuantity: number; packagePriceCents: Cents }
);
type NewPurchase = {
  // C-2: el llamador conserva este id entre reintentos; repetirlo devuelve la compra existente.
  id?: Id; supplierId: Id; paymentTerm: PurchasePaymentTerm; dueDate?: IsoDate;
  initialPaidCents?: Cents; notes?: string; lines: NewPurchaseLine[]; userId: Id;
};

interface PurchasesService {
  listSuppliers(): Promise<Supplier[]>;
  createSupplier(input: {
    name: string; phone: string; orderChannel: string; notes?: string; active?: boolean;
  }): Promise<Result<Supplier>>;
  updateSupplier(input: {
    id: Id; name?: string; phone?: string; orderChannel?: string; notes?: string; active?: boolean;
  }): Promise<Result<Supplier>>;
  listPurchases(supplierId?: Id): Promise<Purchase[]>;
  registerPurchase(input: NewPurchase): Promise<Result<Purchase>>;
  listSupplierPayments(purchaseId?: Id): Promise<SupplierPayment[]>;
  registerSupplierPayment(input: {
    // C-2: el llamador conserva este id entre reintentos; repetirlo devuelve el abono existente.
    id?: Id;
    purchaseId: Id; amountCents: Cents; note?: string; userId: Id;
  }): Promise<Result<SupplierPayment>>;
}

type DailyShiftReport = {
  sessionId: Id; sellerId: Id; sellerName: string;
  openedAt: IsoDateTime; closedAt?: IsoDateTime; openingFloatCents: Cents;
  cashSalesCents: Cents; qrSalesCents: Cents; totalSalesCents: Cents;
  expensesCents: Cents; expectedCashCents: Cents;
  countedCents?: Cents; differenceCents?: Cents;
};
type ProductProfitReport = {
  productId: Id; productName: string; unitsSold: number;
  revenueCents: Cents; costCents: Cents; profitCents: Cents; marginPercent: number;
};
type WasteReportEntry = {
  movementId: Id; productId: Id; productName: string; lotId: Id;
  quantity: number; reason: WasteReason; lossCents: Cents; occurredAt: IsoDateTime;
};
type WasteAndExpiryReport = {
  wastes: WasteReportEntry[];
  totalWasteLossCents: Cents;
  expiringLots: ExpiringLot[];
};
interface ReportsService {
  getDailyShiftSummary(date: IsoDate): Promise<Result<DailyShiftReport[]>>;
  getProductProfits(from: IsoDate, to: IsoDate): Promise<Result<ProductProfitReport[]>>;
  getWasteAndExpiryReport(from: IsoDate, to: IsoDate, today: IsoDate): Promise<Result<WasteAndExpiryReport>>;
}
```

## Almacenamiento
```ts
interface Repository<T extends { id: Id }> {
  get(id: Id): Promise<T | undefined>;
  list(): Promise<T[]>;
  put(item: T): Promise<void>;
  delete(id: Id): Promise<void>;  // Elimina un registro por id. No valida dependencias.
}
interface AppendOnlyRepository<T extends { id: Id }> {   // no se edita ni se borra
  add(item: T): Promise<void>;
  list(): Promise<T[]>;
}

type Repositories = {
  users: Repository<UserInfo & { passwordHash: string }>;
  categories: Repository<Category>;
  products: Repository<Product>;
  lots: Repository<Lot>;
  stockMovements: AppendOnlyRepository<StockMovement>;
  sales: AppendOnlyRepository<Sale>;
  cashSessions: Repository<CashSession>;
  cashExpenses: AppendOnlyRepository<CashExpense>;
  settings: Repository<{ id: Id; value: unknown }>;
  suppliers: Repository<Supplier>;
  purchases: Repository<Purchase>;
  supplierPayments: AppendOnlyRepository<SupplierPayment>;
  presentations: Repository<ProductPresentation>;
  combos: Repository<Combo>;
  productImages: Repository<ProductImage>;
};

type StorageSnapshot = {
  users: UserRecord[];
  categories: Category[];
  products: Product[];
  lots: Lot[];
  stockMovements: StockMovement[];
  sales: Sale[];
  cashSessions: CashSession[];
  cashExpenses: CashExpense[];
  settings: { id: Id; value: unknown }[];
  suppliers: Supplier[];
  purchases: Purchase[];
  supplierPayments: SupplierPayment[];
  presentations: ProductPresentation[];
  combos: Combo[];
  productImages: ProductImage[];
};

interface Storage {
  repositories: Repositories;
  // Todo o nada. Aquí se guarda una venta con sus movimientos
  transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T>;
  // Lee todas las tablas dentro de una sola transacción BEGIN IMMEDIATE consistente.
  exportSnapshot(): Promise<StorageSnapshot>;
  // En una sola transacción vacía todas las tablas y carga la instantánea.
  // Es el único lugar permitido para vaciar tablas append-only.
  restoreSnapshot(snapshot: StorageSnapshot): Promise<void>;
}
```

`delete` elimina un registro por su `id`. Solo existe en `Repository<T>`, no en `AppendOnlyRepository<T>`: los repositorios append-only, como `stockMovements`, no permiten borrado. La integridad referencial (por ejemplo, no borrar una categoría que todavía tiene productos) es responsabilidad del servicio o caso de uso; `delete` no valida dependencias.

`exportSnapshot` lee todas las tablas dentro de una sola transacción `BEGIN IMMEDIATE` de la cola, para que el respaldo no mezcle datos de momentos distintos. `restoreSnapshot` borra todas las tablas y carga la instantánea dentro de una sola transacción de escritura: si algo falla, la base queda como estaba. Es el único lugar permitido para vaciar tablas append-only; los repositorios normales no ofrecen esa operación.

### Implementación SQLite

La interfaz `Storage` no depende del motor. La implementación de la app es `SqliteStorage`, sobre SQLite WASM en un Web Worker con VFS `opfs-sahpool`; las pruebas usan `MemoryDriver` con una base `:memory:`. El driver y el SQL se mantienen dentro de `src/storage/`. Las transacciones serializan operaciones, usan `BEGIN IMMEDIATE` y entregan repositorios ligados a la transacción. Dentro de `Storage.transaction`, el servicio usa esos repositorios recibidos, nunca `storage.repositories` globales.

El esquema se controla con `PRAGMA user_version`. Las migraciones publicadas son acumulativas y no se editan:

| Versión | Cambio |
| --- | --- |
| v1 | Esquema relacional completo de las entidades de este contrato, incluidas presentaciones, combos, imágenes y tablas hijas de compras y ventas. No contiene tablas de clientes. |
| v2 | Triggers de inmutabilidad para movimientos de stock, ventas y líneas, gastos de caja y pagos a proveedores. |
| v3 | Columna `normal_unit_price_cents` en `sale_line_components`, expuesta por el contrato como `normalUnitPriceCents`, para conservar el precio normal de cada componente de combo al vender. En filas antiguas puede ser `NULL`. |
| v4 | Columnas `line_total_cents`, `presentation_id`, `presentation_name`, `package_quantity` y `units_per_presentation` en `purchase_lines`. La migración rellena `line_total_cents = quantity × unit_cost_cents` en las filas antiguas. `presentation_id` es una instantánea histórica, sin clave foránea. |

`ProductPresentation` guarda nombre, producto, unidades por presentación (entero ≥ 2), precio en centavos y estado activo. `Combo` guarda un precio propio y componentes con producto y cantidad en unidades; una venta solo procede si todos tienen stock. Las líneas de venta son una unión discriminada (`product`, `presentation` o `combo`), conservan el precio vigente y enlazan los movimientos de stock generados. La venta por presentación o combo descuenta componentes por PEPS dentro de una sola transacción.

`ProductImage` usa `mimeType: 'image/jpeg'` y `dataBase64` sin prefijo, validado como base64. El repositorio convierte el contenido a BLOB al guardarlo y vuelve a base64 al leerlo. Las presentaciones, combos e imágenes forman parte de `Repositories`, `StorageSnapshot`, la validación de respaldo y la restauración. No existen repositorios ni tablas de clientes; el crédito con proveedores (`RF-COM-07`) permanece.
