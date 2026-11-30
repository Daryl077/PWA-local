/** Almacenamiento en memoria para pruebas del módulo de ventas. No usa Dexie. */
import type { Id } from '../../../contracts/common'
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
} from '../../../contracts/entities'
import type {
  AppendOnlyRepository,
  Repositories,
  Repository,
  Storage,
} from '../../../contracts/storage'

export class MemoryRepository<T extends { id: Id }> implements Repository<T> {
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

export class MemoryAppendOnlyRepository<T extends { id: Id }>
  implements AppendOnlyRepository<T>
{
  readonly items: T[] = []
  failOnAdd = false

  async add(item: T): Promise<void> {
    if (this.failOnAdd) throw new Error('Fallo simulado al guardar')
    this.items.push(item)
  }

  async list(): Promise<T[]> {
    return [...this.items]
  }
}

/**
 * Almacenamiento en memoria que imita a Dexie: si `work` lanza, restaura el
 * estado anterior para que una transacción fallida no deje datos a medias.
 */
export class MemoryStorage implements Storage {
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
  readonly repositories: Repositories
  transactionCalls = 0

  constructor() {
    this.repositories = {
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
  }

  async transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    this.transactionCalls += 1
    const repositories = this.rows()
    const snapshot = repositories.map((repository) => [...repository.items])

    try {
      return await work(this.repositories)
    } catch (error) {
      repositories.forEach((repository, index) => {
        repository.items.splice(0, repository.items.length, ...(snapshot[index] ?? []))
      })
      throw error
    }
  }

  private rows(): Array<{ items: Array<{ id: Id }> }> {
    return [
      this.users,
      this.categories,
      this.products,
      this.lots,
      this.stockMovements,
      this.sales,
      this.cashSessions,
      this.cashExpenses,
      this.settings,
      this.suppliers,
      this.purchases,
      this.supplierPayments,
    ]
  }
}
