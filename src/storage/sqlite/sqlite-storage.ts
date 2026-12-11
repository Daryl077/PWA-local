import type { SqlDriver, SqlExecutor, SqlRow, SqlValue } from './driver'
import type {
  CashExpense, CashSession, Category, Combo, ComboSaleComponent, Lot, Product, ProductImage,
  ProductPresentation, Purchase, Sale, SaleLine, Setting, StockMovement,
  Supplier, SupplierPayment, UserRecord,
} from '../../contracts/entities'
import type {
  AppendOnlyRepository, Id, Repository, Repositories, Storage, StorageSnapshot,
} from '../../contracts/storage'
import { decodeImageBase64, encodeImageBase64 } from './image-bytes'
import { immutableTriggerNames, immutableTriggerSql } from './immutable-triggers'

type Mapping<T> = { columns: string; values(item: T): SqlValue[]; entity(row: SqlRow): T }

function text(row: SqlRow, key: string): string { return String(row[key] ?? '') }
function number(row: SqlRow, key: string): number { return Number(row[key] ?? 0) }
function optionalText(row: SqlRow, key: string): string | undefined {
  const value = row[key]
  return value === null || value === undefined ? undefined : String(value)
}
function optionalNumber(row: SqlRow, key: string): number | undefined {
  const value = row[key]
  return value === null || value === undefined ? undefined : Number(value)
}
function bool(row: SqlRow, key: string): boolean { return Number(row[key]) === 1 }
function placeholders(count: number): string { return Array.from({ length: count }, () => '?').join(', ') }

const usersMapping: Mapping<UserRecord> = {
  columns: 'id, name, role, active, password_hash',
  values: (item) => [item.id, item.name, item.role, Number(item.active), item.passwordHash],
  entity: (row) => ({ id: text(row, 'id'), name: text(row, 'name'), role: text(row, 'role') as UserRecord['role'], active: bool(row, 'active'), passwordHash: text(row, 'password_hash') }),
}
const categoriesMapping: Mapping<Category> = {
  columns: 'id, name, expiry_alert_days', values: (item) => [item.id, item.name, item.expiryAlertDays],
  entity: (row) => ({ id: text(row, 'id'), name: text(row, 'name'), expiryAlertDays: number(row, 'expiry_alert_days') }),
}
const productsMapping: Mapping<Product> = {
  columns: 'id, name, category_id, price_cents, cost_cents, min_stock, is_favorite, active',
  values: (item) => [item.id, item.name, item.categoryId, item.priceCents, item.costCents, item.minStock, Number(item.isFavorite), Number(item.active)],
  entity: (row) => ({ id: text(row, 'id'), name: text(row, 'name'), categoryId: text(row, 'category_id'), priceCents: number(row, 'price_cents'), costCents: number(row, 'cost_cents'), minStock: number(row, 'min_stock'), isFavorite: bool(row, 'is_favorite'), active: bool(row, 'active') }),
}
const presentationsMapping: Mapping<ProductPresentation> = {
  columns: 'id, product_id, name, units_per_presentation, price_cents, active',
  values: (item) => [item.id, item.productId, item.name, item.unitsPerPresentation, item.priceCents, Number(item.active)],
  entity: (row) => ({ id: text(row, 'id'), productId: text(row, 'product_id'), name: text(row, 'name'), unitsPerPresentation: number(row, 'units_per_presentation'), priceCents: number(row, 'price_cents'), active: bool(row, 'active') }),
}
const combosMapping: Mapping<Omit<Combo, 'components'>> = {
  columns: 'id, name, price_cents, active', values: (item) => [item.id, item.name, item.priceCents, Number(item.active)],
  entity: (row) => ({ id: text(row, 'id'), name: text(row, 'name'), priceCents: number(row, 'price_cents'), active: bool(row, 'active') }),
}
const productImagesMapping: Mapping<ProductImage> = {
  columns: 'id, product_id, mime_type, data, created_at',
  values: (item) => [item.id, item.productId, item.mimeType, decodeImageBase64(item.dataBase64), item.createdAt],
  entity: (row) => ({ id: text(row, 'id'), productId: text(row, 'product_id'), mimeType: 'image/jpeg', dataBase64: encodeImageBase64(row.data as Uint8Array), createdAt: text(row, 'created_at') }),
}
const lotsMapping: Mapping<Lot> = {
  columns: 'id, product_id, expiry_date, unit_cost_cents, received_at',
  values: (item) => [item.id, item.productId, item.expiryDate, item.unitCostCents, item.receivedAt],
  entity: (row) => ({ id: text(row, 'id'), productId: text(row, 'product_id'), expiryDate: text(row, 'expiry_date'), unitCostCents: number(row, 'unit_cost_cents'), receivedAt: text(row, 'received_at') }),
}
const cashSessionsMapping: Mapping<CashSession> = {
  columns: 'id, seller_id, opened_at, opening_float_cents, closed_at, counted_cents, expected_cents, difference_cents, explanation',
  values: (item) => [item.id, item.sellerId, item.openedAt, item.openingFloatCents, item.closedAt ?? null, item.closing?.countedCents ?? null, item.closing?.expectedCents ?? null, item.closing?.differenceCents ?? null, item.closing?.explanation ?? null],
  entity: (row) => {
    const closedAt = optionalText(row, 'closed_at')
    const countedCents = row.counted_cents === null ? undefined : number(row, 'counted_cents')
    const closing = countedCents === undefined ? undefined : { countedCents, expectedCents: number(row, 'expected_cents'), differenceCents: number(row, 'difference_cents'), explanation: text(row, 'explanation') }
    return { id: text(row, 'id'), sellerId: text(row, 'seller_id'), openedAt: text(row, 'opened_at'), openingFloatCents: number(row, 'opening_float_cents'), ...(closedAt ? { closedAt } : {}), ...(closing ? { closing } : {}) }
  },
}
const cashExpensesMapping: Mapping<CashExpense> = {
  columns: 'id, cash_session_id, amount_cents, description, created_at',
  values: (item) => [item.id, item.cashSessionId, item.amountCents, item.description, item.createdAt],
  entity: (row) => ({ id: text(row, 'id'), cashSessionId: text(row, 'cash_session_id'), amountCents: number(row, 'amount_cents'), description: text(row, 'description'), createdAt: text(row, 'created_at') }),
}
const settingsMapping: Mapping<Setting> = {
  columns: 'id, value_json', values: (item) => [item.id, JSON.stringify(item.value) ?? 'null'],
  entity: (row) => ({ id: text(row, 'id'), value: JSON.parse(text(row, 'value_json')) as unknown }),
}
const suppliersMapping: Mapping<Supplier> = {
  columns: 'id, name, phone, order_channel, notes, active',
  values: (item) => [item.id, item.name, item.phone, item.orderChannel, item.notes, Number(item.active)],
  entity: (row) => ({ id: text(row, 'id'), name: text(row, 'name'), phone: text(row, 'phone'), orderChannel: text(row, 'order_channel'), notes: text(row, 'notes'), active: bool(row, 'active') }),
}
const purchasesMapping: Mapping<Omit<Purchase, 'lines'>> = {
  columns: 'id, supplier_id, payment_term, due_date, total_cents, paid_cents, notes, user_id, created_at',
  values: (item) => [item.id, item.supplierId, item.paymentTerm, item.dueDate ?? null, item.totalCents, item.paidCents, item.notes, item.userId, item.createdAt],
  entity: (row) => ({ id: text(row, 'id'), supplierId: text(row, 'supplier_id'), paymentTerm: text(row, 'payment_term') as Purchase['paymentTerm'], ...(optionalText(row, 'due_date') ? { dueDate: optionalText(row, 'due_date') } : {}), totalCents: number(row, 'total_cents'), paidCents: number(row, 'paid_cents'), notes: text(row, 'notes'), userId: text(row, 'user_id'), createdAt: text(row, 'created_at') }),
}
const supplierPaymentsMapping: Mapping<SupplierPayment> = {
  columns: 'id, purchase_id, supplier_id, amount_cents, note, user_id, paid_at',
  values: (item) => [item.id, item.purchaseId, item.supplierId, item.amountCents, item.note, item.userId, item.paidAt],
  entity: (row) => ({ id: text(row, 'id'), purchaseId: text(row, 'purchase_id'), supplierId: text(row, 'supplier_id'), amountCents: number(row, 'amount_cents'), note: text(row, 'note'), userId: text(row, 'user_id'), paidAt: text(row, 'paid_at') }),
}

function movementValues(item: StockMovement): SqlValue[] {
  return [item.id, item.productId, item.lotId, item.occurredAt, item.userId, item.type,
    'quantity' in item ? item.quantity : null,
    item.type === 'sale' ? item.saleId : null,
    item.type === 'adjustment' ? item.delta : null,
    'reason' in item ? item.reason : null,
    item.type === 'waste' ? item.lossCents : null]
}
function movementFromRow(row: SqlRow): StockMovement {
  const base = { id: text(row, 'id'), productId: text(row, 'product_id'), lotId: text(row, 'lot_id'), occurredAt: text(row, 'occurred_at'), userId: text(row, 'user_id') }
  switch (text(row, 'type')) {
    case 'receipt': return { ...base, type: 'receipt', quantity: number(row, 'quantity') }
    case 'sale': return { ...base, type: 'sale', quantity: number(row, 'quantity'), saleId: text(row, 'sale_id') }
    case 'waste': return { ...base, type: 'waste', quantity: number(row, 'quantity'), reason: text(row, 'reason') as Extract<StockMovement, { type: 'waste' }>['reason'], lossCents: number(row, 'loss_cents') }
    default: return { ...base, type: 'adjustment', delta: number(row, 'delta'), reason: text(row, 'reason') }
  }
}
const movementColumns = 'id, product_id, lot_id, occurred_at, user_id, type, quantity, sale_id, delta, reason, loss_cents'

function saleValues(item: Sale): SqlValue[] {
  return [item.id, item.cashSessionId, item.sellerId, item.totalCents, item.payment.type,
    item.payment.type === 'cash' ? item.payment.receivedCents : null,
    item.payment.type === 'cash' ? item.payment.changeCents : null,
    item.payment.type === 'qr' ? 1 : null, item.createdAt]
}
const saleColumns = 'id, cash_session_id, seller_id, total_cents, payment_type, received_cents, change_cents, receipt_confirmed, created_at'
const saleLineColumns = 'sale_id, line_index, type, product_id, lot_id, presentation_id, combo_id, quantity, units_per_presentation, unit_price_cents, unit_cost_cents'
function saleFromRow(row: SqlRow, lines: SaleLine[]): Sale {
  const payment: Sale['payment'] = text(row, 'payment_type') === 'cash'
    ? { type: 'cash', receivedCents: number(row, 'received_cents'), changeCents: number(row, 'change_cents') }
    : { type: 'qr', receiptConfirmed: true }
  return { id: text(row, 'id'), cashSessionId: text(row, 'cash_session_id'), sellerId: text(row, 'seller_id'), lines, totalCents: number(row, 'total_cents'), payment, createdAt: text(row, 'created_at') }
}

async function insertSaleLine(executor: SqlExecutor, saleId: Id, lineIndex: number, line: SaleLine): Promise<void> {
  const productLine = line.type === 'product'
  const presentationLine = line.type === 'presentation'
  await executor.execute(`INSERT INTO sale_lines (${saleLineColumns}) VALUES (${placeholders(11)})`, [
    saleId, lineIndex, line.type, productLine || presentationLine ? line.productId : null,
    productLine ? line.lotId : null, presentationLine ? line.presentationId : null,
    line.type === 'combo' ? line.comboId : null, line.quantity,
    presentationLine ? line.unitsPerPresentation : null, line.unitPriceCents,
    productLine ? line.unitCostCents : null,
  ])
  if (line.type === 'combo') {
    await insertSaleComponents(executor, saleId, lineIndex, line.components)
  }
  await insertSaleMovements(executor, saleId, lineIndex, line.stockMovementIds)
}

async function insertSaleComponents(executor: SqlExecutor, saleId: Id, lineIndex: number, components: ComboSaleComponent[]): Promise<void> {
  for (const [componentIndex, component] of components.entries()) {
    await executor.execute('INSERT INTO sale_line_components (sale_id, line_index, component_index, product_id, quantity, normal_unit_price_cents) VALUES (?, ?, ?, ?, ?, ?)', [saleId, lineIndex, componentIndex, component.productId, component.quantity, component.normalUnitPriceCents ?? null])
  }
}

async function insertSaleMovements(executor: SqlExecutor, saleId: Id, lineIndex: number, movementIds: Id[]): Promise<void> {
  for (const movementId of movementIds) {
    await executor.execute('INSERT INTO sale_line_movements (sale_id, line_index, movement_id) VALUES (?, ?, ?)', [saleId, lineIndex, movementId])
  }
}

async function insertSale(executor: SqlExecutor, sale: Sale): Promise<void> {
  await insertMapped(executor, 'sales', { columns: saleColumns, values: saleValues, entity: (row) => saleFromRow(row, []) }, sale)
  for (const [lineIndex, line] of sale.lines.entries()) await insertSaleLine(executor, sale.id, lineIndex, line)
}

async function clearSnapshotData(executor: SqlExecutor): Promise<void> {
  for (const name of immutableTriggerNames) await executor.execute(`DROP TRIGGER IF EXISTS ${name}`)
  const tables = [
    'sale_line_movements', 'sale_line_components', 'sale_lines', 'stock_movements', 'sales', 'cash_expenses',
    'supplier_payments', 'purchase_lines', 'purchases', 'combo_components', 'combos', 'product_images',
    'product_presentations', 'lots', 'products', 'categories', 'cash_sessions', 'suppliers', 'users', 'settings',
  ]
  for (const table of tables) await executor.execute(`DELETE FROM ${table}`)
}

async function writeRows<T>(rows: T[], save: (row: T) => Promise<void>): Promise<void> {
  for (const row of rows) await save(row)
}

async function writeSnapshotData(repos: Repositories, snapshot: StorageSnapshot): Promise<void> {
  await writeRows(snapshot.users, (value) => repos.users.put(value))
  await writeRows(snapshot.categories, (value) => repos.categories.put(value))
  await writeRows(snapshot.products, (value) => repos.products.put(value))
  await writeRows(snapshot.suppliers, (value) => repos.suppliers.put(value))
  await writeRows(snapshot.cashSessions, (value) => repos.cashSessions.put(value))
  await writeRows(snapshot.lots, (value) => repos.lots.put(value))
  await writeRows(snapshot.presentations, (value) => repos.presentations.put(value))
  await writeRows(snapshot.combos, (value) => repos.combos.put(value))
  await writeRows(snapshot.productImages, (value) => repos.productImages.put(value))
  await writeRows(snapshot.purchases, (value) => repos.purchases.put(value))
  await writeRows(snapshot.stockMovements, (value) => repos.stockMovements.add(value))
  await writeRows(snapshot.sales, (value) => repos.sales.add(value))
  await writeRows(snapshot.cashExpenses, (value) => repos.cashExpenses.add(value))
  await writeRows(snapshot.supplierPayments, (value) => repos.supplierPayments.add(value))
  await writeRows(snapshot.settings, (value) => repos.settings.put(value))
}

async function insertMapped<T>(executor: SqlExecutor, table: string, mapping: Mapping<T>, item: T): Promise<void> {
  await executor.execute(`INSERT INTO ${table} (${mapping.columns}) VALUES (${placeholders(mapping.values(item).length)})`, mapping.values(item))
}
async function upsertMapped<T extends { id: Id }>(executor: SqlExecutor, table: string, mapping: Mapping<T>, item: T): Promise<void> {
  const columns = mapping.columns.split(', ')
  const updates = columns.filter((column) => column !== 'id').map((column) => `${column} = excluded.${column}`).join(', ')
  await executor.execute(`INSERT INTO ${table} (${mapping.columns}) VALUES (${placeholders(columns.length)}) ON CONFLICT(id) DO UPDATE SET ${updates}`, mapping.values(item))
}
async function getMapped<T>(executor: SqlExecutor, table: string, mapping: Mapping<T>, id: Id): Promise<T | undefined> {
  const [row] = await executor.query(`SELECT ${mapping.columns} FROM ${table} WHERE id = ?`, [id])
  return row ? mapping.entity(row) : undefined
}
async function listMapped<T>(executor: SqlExecutor, table: string, mapping: Mapping<T>): Promise<T[]> {
  const rows = await executor.query(`SELECT ${mapping.columns} FROM ${table} ORDER BY id`)
  return rows.map(mapping.entity)
}

function sqliteError(error: unknown): { message: string; code?: number } {
  if (error instanceof Error) return { message: error.message, code: 'code' in error ? Number(error.code) : undefined }
  return { message: String(error) }
}
function foreignKeyError(error: unknown): boolean {
  const details = sqliteError(error)
  return details.code === 787 || /FOREIGN KEY constraint failed|SQLITE_CONSTRAINT_FOREIGNKEY/i.test(details.message)
}
function translatedForeignKeyError(error: unknown, entity: string): Error {
  if (!foreignKeyError(error)) return error instanceof Error ? error : new Error(String(error))
  if (entity === 'product') return new Error('No se puede borrar el producto porque tiene lotes, movimientos o ventas asociados. Desactívalo en su lugar.')
  if (entity === 'category') return new Error('No se puede borrar la categoría porque tiene productos asociados. Cambia primero la categoría de esos productos.')
  return new Error(`No se puede guardar o borrar ${entity} porque tiene datos relacionados. Revisa las referencias antes de volver a intentarlo.`)
}

export class SqliteStorage implements Storage {
  readonly repositories: Repositories

  constructor(private readonly driver: SqlDriver) {
    this.repositories = this.createRepositories(driver, false)
  }

  async close(): Promise<void> { await this.driver.close() }

  async transaction<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    try {
      return await this.driver.transaction((transaction) => work(this.createRepositories(transaction, true)))
    } catch (error) {
      if (foreignKeyError(error)) throw translatedForeignKeyError(error, 'los datos')
      throw error
    }
  }

  async exportSnapshot(): Promise<StorageSnapshot> {
    return await this.transaction(async (repos) => ({
      users: await repos.users.list(), categories: await repos.categories.list(), products: await repos.products.list(),
      lots: await repos.lots.list(), stockMovements: await repos.stockMovements.list(), sales: await repos.sales.list(),
      cashSessions: await repos.cashSessions.list(), cashExpenses: await repos.cashExpenses.list(), settings: await repos.settings.list(),
      suppliers: await repos.suppliers.list(), purchases: await repos.purchases.list(), supplierPayments: await repos.supplierPayments.list(),
      presentations: await repos.presentations.list(), combos: await repos.combos.list(), productImages: await repos.productImages.list(),
    }))
  }

  async restoreSnapshot(snapshot: StorageSnapshot): Promise<void> {
    await this.driver.transaction(async (tx) => {
      await tx.execute('PRAGMA defer_foreign_keys = ON')
      await clearSnapshotData(tx)
      await writeSnapshotData(this.createRepositories(tx, true), snapshot)
      await tx.execute(immutableTriggerSql)
    })
  }

  private createRepositories(executor: SqlExecutor, transactionScoped: boolean): Repositories {
    const atomic = async <T>(work: (tx: SqlExecutor) => Promise<T>): Promise<T> => {
      if (transactionScoped) return await work(executor)
      return await this.driver.transaction(work)
    }
    const repository = <T extends { id: Id }>(table: string, mapping: Mapping<T>, entity: string): Repository<T> => ({
      get: (id) => getMapped(executor, table, mapping, id),
      list: () => listMapped(executor, table, mapping),
      put: (item) => atomic((tx) => upsertMapped(tx, table, mapping, item)),
      delete: async (id) => {
        try { await atomic((tx) => tx.execute(`DELETE FROM ${table} WHERE id = ?`, [id])) }
        catch (error) { throw translatedForeignKeyError(error, entity) }
      },
    })
    const appendOnly = <T extends { id: Id }>(table: string, columns: string, values: (item: T) => SqlValue[], entity: (row: SqlRow) => T): AppendOnlyRepository<T> => ({
      add: async (item) => atomic((tx) => insertMapped(tx, table, { columns, values, entity }, item)),
      list: async () => (await executor.query(`SELECT ${columns} FROM ${table} ORDER BY id`)).map(entity),
    })

    const repos: Repositories = {
      users: repository('users', usersMapping, 'el usuario'),
      categories: repository('categories', categoriesMapping, 'category'),
      products: repository('products', productsMapping, 'product'),
      lots: repository('lots', lotsMapping, 'el lote'),
      stockMovements: appendOnly('stock_movements', movementColumns, movementValues, movementFromRow),
      sales: this.createSalesRepository(executor, atomic),
      cashSessions: repository('cash_sessions', cashSessionsMapping, 'la caja'),
      cashExpenses: appendOnly('cash_expenses', cashExpensesMapping.columns, cashExpensesMapping.values, cashExpensesMapping.entity),
      settings: repository('settings', settingsMapping, 'la configuración'),
      suppliers: repository('suppliers', suppliersMapping, 'el proveedor'),
      purchases: this.createPurchasesRepository(executor, atomic),
      supplierPayments: appendOnly('supplier_payments', supplierPaymentsMapping.columns, supplierPaymentsMapping.values, supplierPaymentsMapping.entity),
      presentations: repository('product_presentations', presentationsMapping, 'la presentación'),
      combos: this.createCombosRepository(executor, atomic),
      productImages: repository('product_images', productImagesMapping, 'la imagen'),
    }
    return repos
  }

  private createCombosRepository(executor: SqlExecutor, atomic: <T>(work: (tx: SqlExecutor) => Promise<T>) => Promise<T>): Repository<Combo> {
    const get = async (id: Id): Promise<Combo | undefined> => {
      const parent = await getMapped(executor, 'combos', combosMapping, id)
      if (!parent) return undefined
      const rows = await executor.query('SELECT product_id, quantity FROM combo_components WHERE combo_id = ? ORDER BY component_index', [id])
      return { ...parent, components: rows.map((row) => ({ productId: text(row, 'product_id'), quantity: number(row, 'quantity') })) }
    }
    const list = async (): Promise<Combo[]> => {
      const [parents, components] = await Promise.all([
        executor.query(`SELECT ${combosMapping.columns} FROM combos ORDER BY id`),
        executor.query('SELECT combo_id, component_index, product_id, quantity FROM combo_components ORDER BY combo_id, component_index'),
      ])
      const byId = new Map<string, Combo['components']>()
      for (const row of components) {
        const id = text(row, 'combo_id')
        const values = byId.get(id) ?? []
        values.push({ productId: text(row, 'product_id'), quantity: number(row, 'quantity') })
        byId.set(id, values)
      }
      return parents.map((row) => ({ ...combosMapping.entity(row), components: byId.get(text(row, 'id')) ?? [] }))
    }
    return {
      get, list,
      put: (item) => atomic(async (tx) => {
        await upsertMapped(tx, 'combos', combosMapping, item)
        await tx.execute('DELETE FROM combo_components WHERE combo_id = ?', [item.id])
        for (const [index, component] of item.components.entries()) await tx.execute('INSERT INTO combo_components (combo_id, component_index, product_id, quantity) VALUES (?, ?, ?, ?)', [item.id, index, component.productId, component.quantity])
      }),
      delete: async (id) => { try { await atomic((tx) => tx.execute('DELETE FROM combos WHERE id = ?', [id])) } catch (error) { throw translatedForeignKeyError(error, 'el combo') } },
    }
  }

  private createPurchasesRepository(executor: SqlExecutor, atomic: <T>(work: (tx: SqlExecutor) => Promise<T>) => Promise<T>): Repository<Purchase> {
    const load = async (row: SqlRow, tx = executor): Promise<Purchase> => {
      const parent = purchasesMapping.entity(row)
      const lines = await tx.query('SELECT product_id, lot_id, quantity, unit_cost_cents, line_total_cents, expiry_date, presentation_id, presentation_name, package_quantity, units_per_presentation FROM purchase_lines WHERE purchase_id = ? ORDER BY line_index', [parent.id])
      return {
        ...parent,
        lines: lines.map((line) => {
          const quantity = number(line, 'quantity')
          const unitCostCents = number(line, 'unit_cost_cents')
          const lineTotalCents = optionalNumber(line, 'line_total_cents') ?? quantity * unitCostCents
          const presentationId = optionalText(line, 'presentation_id')
          const presentationName = optionalText(line, 'presentation_name')
          const packageQuantity = optionalNumber(line, 'package_quantity')
          const unitsPerPresentation = optionalNumber(line, 'units_per_presentation')
          return {
            productId: text(line, 'product_id'),
            lotId: text(line, 'lot_id'),
            quantity,
            unitCostCents,
            lineTotalCents,
            expiryDate: text(line, 'expiry_date'),
            ...(presentationId === undefined ? {} : { presentationId }),
            ...(presentationName === undefined ? {} : { presentationName }),
            ...(packageQuantity === undefined ? {} : { packageQuantity }),
            ...(unitsPerPresentation === undefined ? {} : { unitsPerPresentation }),
          }
        }),
      }
    }
    const get = async (id: Id): Promise<Purchase | undefined> => {
      const [row] = await executor.query(`SELECT ${purchasesMapping.columns} FROM purchases WHERE id = ?`, [id])
      return row ? await load(row) : undefined
    }
    const list = async (): Promise<Purchase[]> => {
      const rows = await executor.query(`SELECT ${purchasesMapping.columns} FROM purchases ORDER BY id`)
      return await Promise.all(rows.map((row) => load(row)))
    }
    return {
      get, list,
      put: (item) => atomic(async (tx) => {
        await upsertMapped(tx, 'purchases', purchasesMapping, item)
        await tx.execute('DELETE FROM purchase_lines WHERE purchase_id = ?', [item.id])
        for (const [index, line] of item.lines.entries()) await tx.execute('INSERT INTO purchase_lines (purchase_id, line_index, product_id, lot_id, quantity, unit_cost_cents, line_total_cents, expiry_date, presentation_id, presentation_name, package_quantity, units_per_presentation) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [item.id, index, line.productId, line.lotId, line.quantity, line.unitCostCents, line.lineTotalCents, line.expiryDate, line.presentationId ?? null, line.presentationName ?? null, line.packageQuantity ?? null, line.unitsPerPresentation ?? null])
      }),
      delete: async (id) => { try { await atomic((tx) => tx.execute('DELETE FROM purchases WHERE id = ?', [id])) } catch (error) { throw translatedForeignKeyError(error, 'la compra') } },
    }
  }

  private createSalesRepository(executor: SqlExecutor, atomic: <T>(work: (tx: SqlExecutor) => Promise<T>) => Promise<T>): AppendOnlyRepository<Sale> {
    const rowToLine = (row: SqlRow, components: SqlRow[], movements: SqlRow[]): SaleLine => {
      const lineIndex = number(row, 'line_index')
      const lineComponents = components.filter((component) => number(component, 'line_index') === lineIndex).map((component) => {
        const normalUnitPriceCents = optionalNumber(component, 'normal_unit_price_cents')
        return {
          productId: text(component, 'product_id'),
          quantity: number(component, 'quantity'),
          ...(normalUnitPriceCents === undefined ? {} : { normalUnitPriceCents }),
        }
      })
      const stockMovementIds = movements.filter((movement) => number(movement, 'line_index') === lineIndex).map((movement) => text(movement, 'movement_id'))
      const type = text(row, 'type')
      if (type === 'product') return { type, productId: text(row, 'product_id'), lotId: text(row, 'lot_id'), quantity: number(row, 'quantity'), unitPriceCents: number(row, 'unit_price_cents'), unitCostCents: number(row, 'unit_cost_cents'), stockMovementIds }
      if (type === 'presentation') return { type, presentationId: text(row, 'presentation_id'), productId: text(row, 'product_id'), quantity: number(row, 'quantity'), unitsPerPresentation: number(row, 'units_per_presentation'), unitPriceCents: number(row, 'unit_price_cents'), stockMovementIds }
      return { type: 'combo', comboId: text(row, 'combo_id'), quantity: number(row, 'quantity'), unitPriceCents: number(row, 'unit_price_cents'), components: lineComponents, stockMovementIds }
    }
    const loadRows = async (saleRows: SqlRow[], tx: SqlExecutor): Promise<Sale[]> => {
      if (!saleRows.length) return []
      const ids = saleRows.map((row) => text(row, 'id'))
      const inSql = placeholders(ids.length)
      const [lines, components, movements] = await Promise.all([
        tx.query(`SELECT ${saleLineColumns} FROM sale_lines WHERE sale_id IN (${inSql}) ORDER BY sale_id, line_index`, ids),
        tx.query(`SELECT sale_id, line_index, component_index, product_id, quantity, normal_unit_price_cents FROM sale_line_components WHERE sale_id IN (${inSql}) ORDER BY sale_id, line_index, component_index`, ids),
        tx.query(`SELECT sale_id, line_index, movement_id FROM sale_line_movements WHERE sale_id IN (${inSql}) ORDER BY sale_id, line_index, movement_id`, ids),
      ])
      const keyOf = (row: SqlRow) => `${text(row, 'sale_id')}:${number(row, 'line_index')}`
      const componentsByLine = new Map<string, SqlRow[]>()
      const movementsByLine = new Map<string, SqlRow[]>()
      for (const component of components) {
        const key = keyOf(component)
        const values = componentsByLine.get(key) ?? []
        values.push(component)
        componentsByLine.set(key, values)
      }
      for (const movement of movements) {
        const key = keyOf(movement)
        const values = movementsByLine.get(key) ?? []
        values.push(movement)
        movementsByLine.set(key, values)
      }
      const linesBySale = new Map<string, SaleLine[]>()
      for (const line of lines) {
        const saleId = text(line, 'sale_id')
        const key = keyOf(line)
        const values = linesBySale.get(saleId) ?? []
        values.push(rowToLine(line, componentsByLine.get(key) ?? [], movementsByLine.get(key) ?? []))
        linesBySale.set(saleId, values)
      }
      return saleRows.map((row) => {
        const id = text(row, 'id')
        return saleFromRow(row, linesBySale.get(id) ?? [])
      })
    }
    const list = async (tx = executor): Promise<Sale[]> => {
      const rows = await tx.query(`SELECT ${saleColumns} FROM sales ORDER BY id`)
      return await loadRows(rows, tx)
    }
    return {
      add: (sale) => atomic((tx) => insertSale(tx, sale)),
      list: () => atomic((tx) => list(tx)),
    }
  }
}
