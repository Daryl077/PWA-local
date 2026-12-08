import type {
  Id,
  Repository,
  AppendOnlyRepository,
  Repositories,
  Storage,
  StorageSnapshot,
} from '../contracts/storage'
import type {
  CashExpense,
  CashSession,
  Category,
  Customer,
  CustomerPayment,
  Lot,
  Product,
  Purchase,
  Sale,
  Setting,
  StockMovement,
  Supplier,
  SupplierPayment,
  UserRecord,
} from '../contracts/entities'
import Dexie, { type Table } from 'dexie'

class AppDatabase extends Dexie {
  users!: Table<UserRecord, unknown>
  categories!: Table<Category, unknown>
  products!: Table<Product, unknown>
  lots!: Table<Lot, unknown>
  stockMovements!: Table<StockMovement, unknown>
  sales!: Table<Sale, unknown>
  cashSessions!: Table<CashSession, unknown>
  cashExpenses!: Table<CashExpense, unknown>
  settings!: Table<Setting, unknown>
  suppliers!: Table<Supplier, unknown>
  purchases!: Table<Purchase, unknown>
  supplierPayments!: Table<SupplierPayment, unknown>
  customers!: Table<Customer, unknown>
  customerPayments!: Table<CustomerPayment, unknown>

  constructor() {
    super('licoreria-db')
    // ⚠️ NUNCA edites version(1). Los datos de los dispositivos dependen de ella.
    this.version(1).stores({
      users: 'id',
      categories: 'id',
      products: 'id',
      lots: 'id',
      stockMovements: 'id',
      sales: 'id',
      cashSessions: 'id',
      cashExpenses: 'id',
      settings: 'id',
    })
    // v2: tablas para módulo de compras y proveedores (RF-COM-01, RF-COM-03, RF-COM-07).
    this.version(2).stores({
      suppliers: 'id',
      purchases: 'id',
      supplierPayments: 'id',
    })
    // v3: clientes y abonos inmutables de cuentas por cobrar (RF-RPT-03).
    this.version(3).stores({ customers: 'id', customerPayments: 'id' })
  }
}

class DexieRepository<T extends { id: Id }> implements Repository<T> {
  constructor(private db: Table<T, unknown>) {}

  async get(id: Id): Promise<T | undefined> {
    return await this.db.get(id)
  }

  async list(): Promise<T[]> {
    return await this.db.toArray()
  }

  async put(item: T): Promise<void> {
    await this.db.put(item)
  }

  async delete(id: Id): Promise<void> {
    await this.db.delete(id)
  }
}

class DexieAppendOnlyRepository<T extends { id: Id }> implements AppendOnlyRepository<T> {
  constructor(private db: Table<T, unknown>) {}

  async add(item: T): Promise<void> {
    await this.db.add(item)
  }

  async list(): Promise<T[]> {
    return await this.db.toArray()
  }
}

export class StorageImpl implements Storage {
  public db = new AppDatabase()

  public repositories: Repositories = {
    users: new DexieRepository(this.db.users),
    categories: new DexieRepository(this.db.categories),
    products: new DexieRepository(this.db.products),
    lots: new DexieRepository(this.db.lots),
    stockMovements: new DexieAppendOnlyRepository(this.db.stockMovements),
    sales: new DexieAppendOnlyRepository(this.db.sales),
    cashSessions: new DexieRepository(this.db.cashSessions),
    cashExpenses: new DexieAppendOnlyRepository(this.db.cashExpenses),
    settings: new DexieRepository(this.db.settings),
    suppliers: new DexieRepository(this.db.suppliers),
    purchases: new DexieRepository(this.db.purchases),
    supplierPayments: new DexieAppendOnlyRepository(this.db.supplierPayments),
    customers: new DexieRepository(this.db.customers),
    customerPayments: new DexieAppendOnlyRepository(this.db.customerPayments),
  }

  async transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return await this.db.transaction('rw', this.allTables(), async () => {
      return await work(this.repositories)
    })
  }

  async exportSnapshot(): Promise<StorageSnapshot> {
    return await this.db.transaction('r', this.allTables(), async () => ({
      users: await this.db.users.toArray(),
      categories: await this.db.categories.toArray(),
      products: await this.db.products.toArray(),
      lots: await this.db.lots.toArray(),
      stockMovements: await this.db.stockMovements.toArray(),
      sales: await this.db.sales.toArray(),
      cashSessions: await this.db.cashSessions.toArray(),
      cashExpenses: await this.db.cashExpenses.toArray(),
      settings: await this.db.settings.toArray(),
      suppliers: await this.db.suppliers.toArray(),
      purchases: await this.db.purchases.toArray(),
      supplierPayments: await this.db.supplierPayments.toArray(),
      customers: await this.db.customers.toArray(),
      customerPayments: await this.db.customerPayments.toArray(),
    }))
  }

  async restoreSnapshot(snapshot: StorageSnapshot): Promise<void> {
    const tables = this.allTables()

    await this.db.transaction('rw', tables, async () => {
      await Promise.all(tables.map((table) => table.clear()))

      await this.db.users.bulkAdd(snapshot.users)
      await this.db.categories.bulkAdd(snapshot.categories)
      await this.db.products.bulkAdd(snapshot.products)
      await this.db.lots.bulkAdd(snapshot.lots)
      await this.db.stockMovements.bulkAdd(snapshot.stockMovements)
      await this.db.sales.bulkAdd(snapshot.sales)
      await this.db.cashSessions.bulkAdd(snapshot.cashSessions)
      await this.db.cashExpenses.bulkAdd(snapshot.cashExpenses)
      await this.db.settings.bulkAdd(snapshot.settings)
      await this.db.suppliers.bulkAdd(snapshot.suppliers)
      await this.db.purchases.bulkAdd(snapshot.purchases)
      await this.db.supplierPayments.bulkAdd(snapshot.supplierPayments)
      await this.db.customers.bulkAdd(snapshot.customers)
      await this.db.customerPayments.bulkAdd(snapshot.customerPayments)
    })
  }

  private allTables(): Table<{ id: Id }, unknown>[] {
    // Todas las tablas comparten la clave primaria 'id'.
    return [
      this.db.users,
      this.db.categories,
      this.db.products,
      this.db.lots,
      this.db.stockMovements,
      this.db.sales,
      this.db.cashSessions,
      this.db.cashExpenses,
      this.db.settings,
      this.db.suppliers,
      this.db.purchases,
      this.db.supplierPayments,
      this.db.customers,
      this.db.customerPayments,
    ] as unknown as Table<{ id: Id }, unknown>[]
  }
}
