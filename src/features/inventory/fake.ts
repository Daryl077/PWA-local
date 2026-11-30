import type { Id, IsoDate, IsoDateTime, Result } from '../../contracts/common'
import type {
  Category,
  Lot,
  Product,
  StockMovement,
  WasteReason,
} from '../../contracts/entities'
import type {
  AuthService,
  ExpiringLot,
  InventoryService,
  LotAllocation,
} from '../../contracts/services'
import { InventoryServiceImpl } from './domain/inventory-catalog-service'
import { LotInventoryServiceImpl } from './domain/inventory-service'
import { MemoryStorage } from './testing/memory-storage'

/** AuthService permisivo para el fake en memoria: el Dueño puede todo. */
function createPermissiveAuth(): AuthService {
  const user = { id: 'fake-user', name: 'Fake', role: 'owner' as const, active: true }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {},
    lock: () => {},
    can: () => true,
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

/**
 * Versión en memoria de InventoryService construida sobre los servicios reales
 * (`LotInventoryServiceImpl` para lotes/stock y `InventoryServiceImpl` para
 * catálogo) y un `MemoryStorage` compartido. Sirve para probar los contratos
 * entre módulos sin depender de Dexie.
 */
export function createInventoryFake(options?: {
  now?: () => IsoDateTime
  newId?: () => Id
}): InventoryService {
  const storage = new MemoryStorage()
  const auth = createPermissiveAuth()

  const lotService = new LotInventoryServiceImpl(storage, auth, options)
  const catalogService = new InventoryServiceImpl(storage, auth)

  return {
    async getStock(productId: Id, today: IsoDate): Promise<number> {
      return lotService.getStock(productId, today)
    },
    async allocateForSale(
      productId: Id,
      quantity: number,
      today: IsoDate,
    ): Promise<Result<LotAllocation[]>> {
      return lotService.allocateForSale(productId, quantity, today)
    },
    async listExpiringLots(
      today: IsoDate,
      viewerRole: 'owner' | 'seller',
    ): Promise<ExpiringLot[]> {
      return lotService.listExpiringLots(today, viewerRole)
    },

    async listCategories(): Promise<Category[]> {
      return catalogService.listCategories()
    },
    async createCategory(input: {
      name: string
      expiryAlertDays: number
    }): Promise<Result<Category>> {
      return catalogService.createCategory(input)
    },
    async updateCategory(input: {
      id: Id
      name?: string
      expiryAlertDays?: number
    }): Promise<Result<Category>> {
      return catalogService.updateCategory(input)
    },
    async deleteCategory(id: Id): Promise<Result<void>> {
      return catalogService.deleteCategory(id)
    },

    async listProducts(): Promise<Product[]> {
      return catalogService.listProducts()
    },
    async listLots(productId?: Id): Promise<Lot[]> {
      const allLots = await storage.repositories.lots.list()
      if (productId === undefined) return allLots
      return allLots.filter((l) => l.productId === productId)
    },
    async listMovements(filter?: {
      productId?: Id
      from?: IsoDateTime
      to?: IsoDateTime
    }): Promise<StockMovement[]> {
      const all = await storage.repositories.stockMovements.list()
      if (!filter) return all
      return all.filter((m) => {
        if (filter.productId && m.productId !== filter.productId) return false
        if (filter.from && m.occurredAt < filter.from) return false
        if (filter.to && m.occurredAt > filter.to) return false
        return true
      })
    },
    async createProduct(input: {
      name: string
      categoryId: Id
      priceCents: number
      costCents: number
      minStock: number
      isFavorite: boolean
      active: boolean
    }): Promise<Result<Product>> {
      return catalogService.createProduct(input)
    },
    async updateProduct(input: {
      id: Id
      name?: string
      categoryId?: Id
      priceCents?: number
      costCents?: number
      minStock?: number
      isFavorite?: boolean
      active?: boolean
    }): Promise<Result<Product>> {
      return catalogService.updateProduct(input)
    },
    async deleteProduct(id: Id): Promise<Result<void>> {
      return catalogService.deleteProduct(id)
    },

    async registerWaste(input: {
      lotId: Id
      quantity: number
      reason: WasteReason
      userId: Id
    }): Promise<Result<StockMovement>> {
      return lotService.registerWaste(input)
    },
    async receiveLot(input: {
      productId: Id
      quantity: number
      expiryDate: IsoDate
      unitCostCents: number
      userId: Id
      acceptExpired?: boolean
    }): Promise<Result<Lot>> {
      return lotService.receiveLot(input)
    },
    async adjustStock(input: {
      lotId: Id
      delta: number
      reason: string
      userId: Id
    }): Promise<Result<StockMovement>> {
      return lotService.adjustStock(input)
    },
  }
}
