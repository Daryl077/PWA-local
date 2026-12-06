// Contrato vigente: src/contracts/services.ts (docs/CONTRATOS.md)
// Permisos en snake_case: 'view_stock' | 'view_costs' | 'edit_prices' | 'adjust_stock' | 'receive_lot' | 'register_waste' | 'manage_categories' | 'manage_products'

export interface InventoryService {
  getStock(productId: Id, today: IsoDate): Promise<number>
  allocateForSale(productId: Id, quantity: number, today: IsoDate): Promise<Result<LotAllocation[]>>
  listExpiringLots(today: IsoDate, viewerRole: Role): Promise<ExpiringLot[]>

  listCategories(): Promise<Category[]>
  createCategory(input: { name: string; expiryAlertDays: number }): Promise<Result<Category>>
  updateCategory(input: { id: Id; name?: string; expiryAlertDays?: number }): Promise<Result<Category>>
  deleteCategory(id: Id): Promise<Result<void>>

  listProducts(): Promise<Product[]>
  listLots(productId?: Id): Promise<Lot[]>
  listMovements(filter?: { productId?: Id; from?: IsoDateTime; to?: IsoDateTime }): Promise<StockMovement[]>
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
  deleteProduct(id: Id): Promise<Result<void>>

  registerWaste(input: { lotId: Id; quantity: number; reason: WasteReason; userId: Id }): Promise<Result<StockMovement>>
  receiveLot(input: {
    productId: Id
    quantity: number
    expiryDate: IsoDate
    unitCostCents: Cents
    userId: Id
    acceptExpired?: boolean
  }): Promise<Result<Lot>>
  adjustStock(input: { lotId: Id; delta: number; reason: string; userId: Id }): Promise<Result<StockMovement>>
}
