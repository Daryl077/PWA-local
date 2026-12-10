import type { Id, IsoDateTime } from '../../contracts/common'
import type {
  CashExpense,
  CashSession,
  Category,
  Combo,
  Lot,
  Product,
  ProductImage,
  ProductPresentation,
  Purchase,
  Sale,
  Setting,
  StockMovement,
  Supplier,
  SupplierPayment,
  UserRecord,
} from '../../contracts/entities'
import type { AuthService, CashService } from '../../contracts/services'
import type { Repositories, Storage, StorageSnapshot } from '../../contracts/storage'
import { CashServiceImpl } from './domain/cash-service'

/** AuthService permisivo para el fake en memoria: el usuario puede todo. */
function createPermissiveAuth(userId: Id = 'fake-user'): AuthService {
  const user: UserRecord = {
    id: userId,
    name: 'Fake User',
    role: 'owner',
    active: true,
    passwordHash: '',
  }
  return {
    currentUser: () => ({ id: user.id, name: user.name, role: user.role, active: user.active }),
    login: async () => ({ ok: true, value: { id: user.id, name: user.name, role: user.role, active: user.active } }),
    logout: () => {},
    lock: () => {},
    can: () => true,
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

class MemoryRepository<T extends { id: Id }> {
  readonly items: T[] = []

  async get(id: Id): Promise<T | undefined> {
    return this.items.find((item) => item.id === id)
  }

  async list(): Promise<T[]> {
    return [...this.items]
  }

  async put(item: T): Promise<void> {
    const index = this.items.findIndex((existing) => existing.id === item.id)
    if (index === -1) this.items.push(item)
    else this.items[index] = item
  }

  async delete(id: Id): Promise<void> {
    const index = this.items.findIndex((item) => item.id === id)
    if (index !== -1) this.items.splice(index, 1)
  }
}

class MemoryAppendOnlyRepository<T extends { id: Id }> {
  readonly items: T[] = []

  async add(item: T): Promise<void> {
    this.items.push(item)
  }

  async list(): Promise<T[]> {
    return [...this.items]
  }
}

class MemoryStorage implements Storage {
  readonly users = new MemoryRepository<UserRecord>()
  readonly categories = new MemoryRepository<Category>()
  readonly products = new MemoryRepository<Product>()
  readonly lots = new MemoryRepository<Lot>()
  readonly stockMovements = new MemoryAppendOnlyRepository<StockMovement>()
  readonly sales = new MemoryAppendOnlyRepository<Sale>()
  readonly cashSessions = new MemoryRepository<CashSession>()
  readonly cashExpenses = new MemoryAppendOnlyRepository<CashExpense>()
  readonly settings = new MemoryRepository<Setting>()
  readonly suppliers = new MemoryRepository<Supplier>()
  readonly purchases = new MemoryRepository<Purchase>()
  readonly supplierPayments = new MemoryAppendOnlyRepository<SupplierPayment>()
  readonly presentations = new MemoryRepository<ProductPresentation>()
  readonly combos = new MemoryRepository<Combo>()
  readonly productImages = new MemoryRepository<ProductImage>()

  readonly repositories: Repositories = {
    users: this.users,
    categories: this.categories,
    products: this.products,
    lots: this.lots,
    stockMovements: this.stockMovements,
    sales: this.sales,
    cashSessions: this.cashSessions,
    cashExpenses: this.cashExpenses,
    settings: this.settings,
    suppliers: this.suppliers,
    purchases: this.purchases,
    supplierPayments: this.supplierPayments,
    presentations: this.presentations,
    combos: this.combos,
    productImages: this.productImages,
  }

  async transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return work(this.repositories)
  }

  async exportSnapshot(): Promise<StorageSnapshot> {
    return {
      users: await this.users.list(),
      categories: await this.categories.list(),
      products: await this.products.list(),
      lots: await this.lots.list(),
      stockMovements: await this.stockMovements.list(),
      sales: await this.sales.list(),
      cashSessions: await this.cashSessions.list(),
      cashExpenses: await this.cashExpenses.list(),
      settings: await this.settings.list(),
      suppliers: await this.suppliers.list(),
      purchases: await this.purchases.list(),
      supplierPayments: await this.supplierPayments.list(),
      presentations: await this.presentations.list(),
      combos: await this.combos.list(),
      productImages: await this.productImages.list(),
    }
  }

  async restoreSnapshot(snapshot: StorageSnapshot): Promise<void> {
    const previous = await this.exportSnapshot()
    try {
      this.replaceAll(snapshot)
    } catch (error) {
      this.replaceAll(previous)
      throw error
    }
  }

  private replaceAll(snapshot: StorageSnapshot): void {
    const rows: Array<{ items: Array<{ id: Id }>; next: Array<{ id: Id }> }> = [
      { items: this.users.items, next: snapshot.users },
      { items: this.categories.items, next: snapshot.categories },
      { items: this.products.items, next: snapshot.products },
      { items: this.lots.items, next: snapshot.lots },
      { items: this.stockMovements.items, next: snapshot.stockMovements },
      { items: this.sales.items, next: snapshot.sales },
      { items: this.cashSessions.items, next: snapshot.cashSessions },
      { items: this.cashExpenses.items, next: snapshot.cashExpenses },
      { items: this.settings.items, next: snapshot.settings },
      { items: this.suppliers.items, next: snapshot.suppliers },
      { items: this.purchases.items, next: snapshot.purchases },
      { items: this.supplierPayments.items, next: snapshot.supplierPayments },
      { items: this.presentations.items, next: snapshot.presentations },
      { items: this.combos.items, next: snapshot.combos },
      { items: this.productImages.items, next: snapshot.productImages },
    ]

    for (const row of rows) {
      const ids = new Set<Id>()
      for (const item of row.next) {
        if (ids.has(item.id)) throw new Error(`La instantánea tiene un id repetido: ${item.id}`)
        ids.add(item.id)
      }
    }

    for (const row of rows) row.items.splice(0, row.items.length, ...row.next)
  }
}

/**
 * Versión en memoria de CashService construida sobre un MemoryStorage
 * compartido. Sirve para probar los contratos sin depender de almacenamiento persistente.
 */
export function createCashFake(options?: {
  now?: () => IsoDateTime
  newId?: () => Id
  sellerId?: Id
}): CashService {
  const storage = new MemoryStorage()
  const auth = createPermissiveAuth(options?.sellerId)
  const service = new CashServiceImpl(storage, auth, options)

  return {
    async getOpenSession(sellerId: Id) {
      return service.getOpenSession(sellerId)
    },
    async openSession(sellerId: Id, openingFloatCents: number) {
      return service.openSession(sellerId, openingFloatCents)
    },
    async addExpense(input: {
      cashSessionId: Id
      amountCents: number
      description: string
    }) {
      return service.addExpense(input)
    },
    async listExpenses(cashSessionId: Id) {
      return service.listExpenses(cashSessionId)
    },
    async getSessionSummary(cashSessionId: Id) {
      return service.getSessionSummary(cashSessionId)
    },
    async closeSession(input: {
      cashSessionId: Id
      countedCents: number
      explanation?: string
    }) {
      return service.closeSession(input)
    },
  }
}
