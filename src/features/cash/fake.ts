import type { Id, IsoDateTime } from '../../contracts/common'
import type {
  CashExpense,
  CashSession,
  Category,
  Lot,
  Product,
  Purchase,
  Sale,
  Setting,
  StockMovement,
  Supplier,
  SupplierPayment,
  UserRecord,
} from '../../contracts/entities'
import type { AuthService, CashService } from '../../contracts/services'
import type { Repositories, Storage } from '../../contracts/storage'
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
  }

  async transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return work(this.repositories)
  }
}

/**
 * Versión en memoria de CashService construida sobre un MemoryStorage
 * compartido. Sirve para probar los contratos sin depender de Dexie.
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
