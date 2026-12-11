// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryDriver } from './memory-driver'
import type { SqlDriver, SqlExecutor, SqlRow, SqlValue } from './driver'
import { decodeImageBase64, encodeImageBase64 } from './image-bytes'
import { applyMigrations, migrations, type Migration } from './migrations'
import { SqliteStorage } from './sqlite-storage'
import { InventoryServiceImpl } from '../../features/inventory'
import { SalesServiceImpl } from '../../features/sales'
import type { AuthService } from '../../contracts/services'

class CountingDriver implements SqlDriver {
  queryCount = 0
  constructor(private readonly inner: SqlDriver) {}
  execute(sql: string, parameters?: readonly SqlValue[]): Promise<void> { return this.inner.execute(sql, parameters) }
  query<T extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]): Promise<T[]> {
    this.queryCount++
    return this.inner.query<T>(sql, parameters)
  }
  transaction<T>(work: (transaction: SqlExecutor) => Promise<T>): Promise<T> {
    return this.inner.transaction((transaction) => work({
      execute: (sql, parameters) => transaction.execute(sql, parameters),
      query: <R extends SqlRow = SqlRow>(sql: string, parameters?: readonly SqlValue[]) => {
        this.queryCount++
        return transaction.query<R>(sql, parameters)
      },
    }))
  }
  close(): Promise<void> { return this.inner.close() }
}

describe('esquema y migraciones SQLite', () => {
  let driver: MemoryDriver

  beforeEach(async () => {
    driver = await MemoryDriver.open()
  })

  afterEach(async () => {
    await driver.close()
  })

  it('migra una base nueva a v4 con todas las tablas y claves foráneas activas', async () => {
    await applyMigrations(driver)

    const version = await driver.query<{ user_version: number }>('PRAGMA user_version')
    const foreignKeys = await driver.query<{ foreign_keys: number }>('PRAGMA foreign_keys')
    const tables = await driver.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )
    const componentColumns = await driver.query<{ name: string }>("PRAGMA table_info('sale_line_components')")
    const purchaseLineColumns = await driver.query<{ name: string }>("PRAGMA table_info('purchase_lines')")

    expect(version[0]?.user_version).toBe(4)
    expect(foreignKeys[0]?.foreign_keys).toBe(1)
    const tableNames = tables.map(({ name }) => name)
    expect(tableNames).toHaveLength(20)
    expect(tableNames).not.toContain('customers')
    expect(tableNames).not.toContain('customer_payments')
    expect(tableNames).toEqual(
      expect.arrayContaining([
        'users', 'categories', 'products', 'product_presentations', 'combos', 'combo_components',
        'product_images', 'lots', 'stock_movements', 'sales', 'sale_lines', 'sale_line_components',
        'sale_line_movements', 'cash_sessions', 'cash_expenses', 'settings', 'suppliers', 'purchases',
        'purchase_lines', 'supplier_payments',
      ]),
    )
    expect(componentColumns.map(({ name }) => name)).toContain('normal_unit_price_cents')
    expect(purchaseLineColumns.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'line_total_cents',
        'presentation_id',
        'presentation_name',
        'package_quantity',
        'units_per_presentation',
      ]),
    )
  })

  it('conserva el precio normal de los componentes de combo en las líneas de venta', async () => {
    await applyMigrations(driver)
    await seedProductAndSession()
    await driver.execute("INSERT INTO combos (id, name, price_cents, active) VALUES ('combo-1', 'Combo', 9000, 1)")
    const storage = new SqliteStorage(driver)
    const sale = {
      id: 'sale-combo-price',
      cashSessionId: 'session-1',
      sellerId: 'seller-1',
      lines: [{
        type: 'combo' as const,
        comboId: 'combo-1',
        quantity: 1,
        unitPriceCents: 9000,
        components: [{ productId: 'product-1', quantity: 1, normalUnitPriceCents: 15000 }],
        stockMovementIds: [],
      }],
      totalCents: 9000,
      payment: { type: 'qr' as const, receiptConfirmed: true as const },
      createdAt: '2026-12-10T10:00:00.000Z',
    }

    await storage.repositories.sales.add(sale)

    await expect(storage.repositories.sales.list()).resolves.toEqual([sale])
  })

  it('migra una base v2 conservando componentes de ventas existentes', async () => {
    await applyMigrations(driver, migrations.slice(0, 2))
    await seedProductAndSession()
    await driver.execute("INSERT INTO combos (id, name, price_cents, active) VALUES ('combo-old', 'Combo anterior', 9000, 1)")
    await driver.execute("INSERT INTO sales (id, cash_session_id, seller_id, total_cents, payment_type, receipt_confirmed, created_at) VALUES ('sale-old', 'session-1', 'seller-1', 9000, 'qr', 1, '2026-12-09T12:01:00.000Z')")
    await driver.execute("INSERT INTO sale_lines (sale_id, line_index, type, combo_id, quantity, unit_price_cents) VALUES ('sale-old', 0, 'combo', 'combo-old', 1, 9000)")
    await driver.execute("INSERT INTO sale_line_components (sale_id, line_index, component_index, product_id, quantity) VALUES ('sale-old', 0, 0, 'product-1', 1)")

    await applyMigrations(driver)

    const storage = new SqliteStorage(driver)
    const component = await driver.query<{ quantity: number; normal_unit_price_cents: number | null }>(
      "SELECT quantity, normal_unit_price_cents FROM sale_line_components WHERE sale_id = 'sale-old'",
    )
    const sales = await storage.repositories.sales.list()
    const version = await driver.query<{ user_version: number }>('PRAGMA user_version')
    expect(version[0]?.user_version).toBe(4)
    expect(component).toEqual([{ quantity: 1, normal_unit_price_cents: null }])
    expect(sales[0]?.lines[0]).toEqual({
      type: 'combo', comboId: 'combo-old', quantity: 1, unitPriceCents: 9000, components: [
        { productId: 'product-1', quantity: 1 },
      ], stockMovementIds: [],
    })
  })

  it('no vuelve a ejecutar una migración ya aplicada', async () => {
    await applyMigrations(driver)
    await driver.execute("INSERT INTO categories (id, name, expiry_alert_days) VALUES ('cat-1', 'Bebidas', 7)")
    await applyMigrations(driver)

    const rows = await driver.query<{ id: string; name: string }>('SELECT id, name FROM categories')
    expect(rows).toEqual([{ id: 'cat-1', name: 'Bebidas' }])
  })

  it('mantiene una transacción completa delante de consultas externas y revierte errores', async () => {
    await driver.execute('CREATE TABLE queue_check (value TEXT NOT NULL)')
    let outsideQuery: Promise<{ count: number }[]> | undefined

    await driver.transaction(async (transaction) => {
      await transaction.execute("INSERT INTO queue_check VALUES ('primero')")
      outsideQuery = driver.query<{ count: number }>('SELECT COUNT(*) AS count FROM queue_check')
      await transaction.execute("INSERT INTO queue_check VALUES ('segundo')")
    })

    expect(await outsideQuery).toEqual([{ count: 2 }])
    await expect(driver.transaction(async (transaction) => {
      await transaction.execute("INSERT INTO queue_check VALUES ('rollback')")
      await transaction.execute('INSERT INTO tabla_inexistente VALUES (1)')
    })).rejects.toThrow()
    const rows = await driver.query<{ count: number }>("SELECT COUNT(*) AS count FROM queue_check WHERE value = 'rollback'")
    expect(rows[0]?.count).toBe(0)
  })

  it('serializa dos transacciones simultáneas sin intercalar su trabajo', async () => {
    await driver.execute('CREATE TABLE concurrent_check (value TEXT NOT NULL)')
    const events: string[] = []
    let releaseFirst: (() => void) | undefined
    let firstStarted: (() => void) | undefined
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve })
    const started = new Promise<void>((resolve) => { firstStarted = resolve })
    const first = driver.transaction(async (tx) => {
      events.push('primera-inicio')
      await tx.execute("INSERT INTO concurrent_check VALUES ('primera')")
      firstStarted?.()
      await firstGate
      events.push('primera-fin')
    })
    await started
    const second = driver.transaction(async (tx) => {
      events.push('segunda-inicio')
      await tx.execute("INSERT INTO concurrent_check VALUES ('segunda')")
      events.push('segunda-fin')
    })
    await Promise.resolve()
    expect(events).toEqual(['primera-inicio'])
    releaseFirst?.()
    await Promise.all([first, second])
    expect(events).toEqual(['primera-inicio', 'primera-fin', 'segunda-inicio', 'segunda-fin'])
    await expect(driver.query('SELECT value FROM concurrent_check ORDER BY rowid')).resolves.toEqual([{ value: 'primera' }, { value: 'segunda' }])
  })

  it('revierte explícitamente un COMMIT con clave foránea diferida y permite la transacción siguiente', async () => {
    await applyMigrations(driver)
    await expect(driver.transaction(async (tx) => {
      await tx.execute("INSERT INTO lots (id, product_id, expiry_date, unit_cost_cents, received_at) VALUES ('broken-lot', 'missing-product', '2027-01-31', 100, '2026-12-09T12:00:00.000Z')")
    })).rejects.toThrow()

    await driver.transaction(async (tx) => {
      await tx.execute("INSERT INTO categories (id, name, expiry_alert_days) VALUES ('after-failure', 'Bebidas', 7)")
    })
    await expect(driver.query("SELECT id FROM lots WHERE id = 'broken-lot'")).resolves.toEqual([])
    await expect(driver.query("SELECT id FROM categories WHERE id = 'after-failure'")).resolves.toEqual([{ id: 'after-failure' }])
  })

  it('consulta cada tabla de venta una sola vez al listar', async () => {
    await applyMigrations(driver)
    const countingDriver = new CountingDriver(driver)
    const storage = new SqliteStorage(countingDriver)
    await storage.repositories.users.put({ id: 'count-user', name: 'Dueño', role: 'owner', active: true, passwordHash: 'hash' })
    await storage.repositories.cashSessions.put({ id: 'count-session', sellerId: 'count-user', openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 0 })
    await storage.repositories.sales.add({ id: 'count-sale', cashSessionId: 'count-session', sellerId: 'count-user', lines: [], totalCents: 0, payment: { type: 'qr', receiptConfirmed: true }, createdAt: '2026-12-10T10:01:00.000Z' })

    countingDriver.queryCount = 0
    await storage.repositories.sales.list()
    expect(countingDriver.queryCount).toBe(4)
  })

  it('permite registrar movimientos antes de la venta y conserva el PEPS de dos lotes en una sola transacción', async () => {
    await applyMigrations(driver)
    const storage = new SqliteStorage(driver)
    const user = { id: 'fifo-user', name: 'Vendedora', role: 'seller' as const, active: true, passwordHash: 'hash' }
    const category = { id: 'fifo-category', name: 'Bebidas', expiryAlertDays: 10 }
    const product = { id: 'fifo-product', name: 'Ron', categoryId: category.id, priceCents: 100, costCents: 50, minStock: 0, isFavorite: false, active: true }
    const firstLot = { id: 'fifo-lot-1', productId: product.id, expiryDate: '2027-01-01', unitCostCents: 45, receivedAt: '2026-12-01T10:00:00.000Z' }
    const secondLot = { id: 'fifo-lot-2', productId: product.id, expiryDate: '2027-02-01', unitCostCents: 50, receivedAt: '2026-12-02T10:00:00.000Z' }
    const session = { id: 'fifo-session', sellerId: user.id, openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 0 }
    await storage.transaction(async (repos) => {
      await repos.users.put(user); await repos.categories.put(category); await repos.products.put(product)
      await repos.lots.put(firstLot); await repos.lots.put(secondLot); await repos.cashSessions.put(session)
      await repos.stockMovements.add({ id: 'fifo-receipt-1', productId: product.id, lotId: firstLot.id, occurredAt: firstLot.receivedAt, userId: user.id, type: 'receipt', quantity: 8 })
      await repos.stockMovements.add({ id: 'fifo-receipt-2', productId: product.id, lotId: secondLot.id, occurredAt: secondLot.receivedAt, userId: user.id, type: 'receipt', quantity: 20 })
    })
    const auth = { currentUser: () => ({ id: user.id, name: user.name, role: user.role, active: true }), can: () => true } as unknown as AuthService
    const inventory = new InventoryServiceImpl(storage, auth)
    const cash = { getOpenSession: async () => session }
    const service = new SalesServiceImpl(storage, inventory, cash, auth, {
      now: () => '2026-12-10T11:00:00.000Z',
      newId: (() => { let id = 0; return () => `fifo-sale-movement-${++id}` })(),
    })

    const result = await service.registerSale({ id: 'fifo-sale', sellerId: user.id, lines: [{ productId: product.id, quantity: 12 }], payment: { type: 'qr', receiptConfirmed: true } }, '2026-12-10')
    expect(result.ok).toBe(true)
    const [sale] = await storage.repositories.sales.list()
    expect(sale?.lines.map((line) => line.type === 'product' ? [line.lotId, line.quantity] : null)).toEqual([[firstLot.id, 8], [secondLot.id, 4]])
    const saleMovements = (await storage.repositories.stockMovements.list()).filter((movement) => movement.type === 'sale')
    expect(saleMovements.map(({ lotId, quantity }) => [lotId, quantity])).toEqual([[firstLot.id, 8], [secondLot.id, 4]])
    await expect(inventory.getStock(product.id, '2026-12-10')).resolves.toBe(16)
  })

  it('traduce los rechazos al borrar productos con lotes y categorías con productos', async () => {
    await applyMigrations(driver)
    const storage = new SqliteStorage(driver)
    await storage.repositories.categories.put({ id: 'restricted-category', name: 'Bebidas', expiryAlertDays: 7 })
    await storage.repositories.products.put({ id: 'restricted-product', name: 'Ron', categoryId: 'restricted-category', priceCents: 100, costCents: 50, minStock: 0, isFavorite: false, active: true })
    await storage.repositories.users.put({ id: 'restricted-user', name: 'Dueño', role: 'owner', active: true, passwordHash: 'hash' })
    await storage.repositories.lots.put({ id: 'restricted-lot', productId: 'restricted-product', expiryDate: '2027-01-01', unitCostCents: 50, receivedAt: '2026-12-10T10:00:00.000Z' })

    await expect(storage.repositories.products.delete('restricted-product')).rejects.toThrow('Desactívalo en su lugar')
    await expect(storage.repositories.categories.delete('restricted-category')).rejects.toThrow('Cambia primero la categoría')
  })

  it('mide list() con 2.000 productos y 5.000 movimientos', async () => {
    await applyMigrations(driver)
    const storage = new SqliteStorage(driver)
    await storage.transaction(async (repos) => {
      await repos.categories.put({ id: 'perf-category', name: 'Prueba', expiryAlertDays: 7 })
      await repos.users.put({ id: 'perf-user', name: 'Dueño', role: 'owner', active: true, passwordHash: 'hash' })
      await repos.products.put({ id: 'perf-product-anchor', name: 'Ancla', categoryId: 'perf-category', priceCents: 100, costCents: 50, minStock: 0, isFavorite: false, active: true })
      await repos.lots.put({ id: 'perf-lot', productId: 'perf-product-anchor', expiryDate: '2027-01-01', unitCostCents: 50, receivedAt: '2026-12-10T10:00:00.000Z' })
      for (let index = 0; index < 1_999; index++) await repos.products.put({ id: `perf-product-${index.toString().padStart(4, '0')}`, name: `Producto ${index}`, categoryId: 'perf-category', priceCents: 100, costCents: 50, minStock: 0, isFavorite: false, active: true })
      for (let index = 0; index < 5_000; index++) await repos.stockMovements.add({ id: `perf-movement-${index.toString().padStart(4, '0')}`, productId: 'perf-product-anchor', lotId: 'perf-lot', occurredAt: '2026-12-10T10:00:00.000Z', userId: 'perf-user', type: 'receipt', quantity: 1 })
    })

    const productStart = performance.now()
    const products = await storage.repositories.products.list()
    const productsMs = performance.now() - productStart
    const movementStart = performance.now()
    const movements = await storage.repositories.stockMovements.list()
    const movementsMs = performance.now() - movementStart
    console.info(`Medición SQLite list(): ${products.length} productos ${productsMs.toFixed(2)} ms; ${movements.length} movimientos ${movementsMs.toFixed(2)} ms`)
    expect(products).toHaveLength(2_000)
    expect(movements).toHaveLength(5_000)
  }, 60_000)

  it('mide list() con 2.000 ventas de 3 líneas cada una', async () => {
    await applyMigrations(driver)
    const storage = new SqliteStorage(driver)
    await storage.transaction(async (repos) => {
      await repos.users.put({ id: 'sales-perf-user', name: 'Vendedora', role: 'seller', active: true, passwordHash: 'hash' })
      await repos.categories.put({ id: 'sales-perf-category', name: 'Prueba', expiryAlertDays: 7 })
      await repos.products.put({ id: 'sales-perf-product', name: 'Producto', categoryId: 'sales-perf-category', priceCents: 100, costCents: 50, minStock: 0, isFavorite: false, active: true })
      await repos.lots.put({ id: 'sales-perf-lot', productId: 'sales-perf-product', expiryDate: '2027-01-01', unitCostCents: 50, receivedAt: '2026-12-10T10:00:00.000Z' })
      await repos.cashSessions.put({ id: 'sales-perf-session', sellerId: 'sales-perf-user', openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 0 })
      for (let index = 0; index < 2_000; index++) {
        await repos.sales.add({
          id: `sales-perf-${index.toString().padStart(4, '0')}`, cashSessionId: 'sales-perf-session', sellerId: 'sales-perf-user',
          lines: Array.from({ length: 3 }, () => ({ type: 'product' as const, productId: 'sales-perf-product', lotId: 'sales-perf-lot', quantity: 1, unitPriceCents: 100, unitCostCents: 50, stockMovementIds: [] })),
          totalCents: 300, payment: { type: 'cash', receivedCents: 300, changeCents: 0 }, createdAt: '2026-12-10T10:00:00.000Z',
        })
      }
    })

    const start = performance.now()
    const sales = await storage.repositories.sales.list()
    const elapsedMs = performance.now() - start
    console.info(`Medición SQLite sales.list(): ${sales.length} ventas / ${sales.reduce((total, sale) => total + sale.lines.length, 0)} líneas ${elapsedMs.toFixed(2)} ms`)
    expect(sales).toHaveLength(2_000)
    expect(sales.every((sale) => sale.lines.length === 3)).toBe(true)
  }, 60_000)

  it('mantiene los triggers de inmutabilidad después de restaurar una instantánea', async () => {
    await applyMigrations(driver)
    const storage = new SqliteStorage(driver)
    await storage.restoreSnapshot({
      users: [{ id: 'owner', name: 'Dueño', role: 'owner', active: true, passwordHash: 'hash' }],
      categories: [{ id: 'category', name: 'Bebidas', expiryAlertDays: 7 }],
      products: [], lots: [], stockMovements: [], sales: [], cashSessions: [], cashExpenses: [],
      settings: [], suppliers: [], purchases: [], supplierPayments: [], presentations: [], combos: [], productImages: [],
    })
    await seedProductAndSession()
    await driver.execute("INSERT INTO sales (id, cash_session_id, seller_id, total_cents, payment_type, received_cents, change_cents, receipt_confirmed, created_at) VALUES ('immutable-sale', 'session-1', 'seller-1', 0, 'qr', NULL, NULL, 1, '2026-12-09T12:01:00.000Z')")
    await driver.execute("INSERT INTO combos (id, name, price_cents, active) VALUES ('immutable-combo', 'Combo', 0, 1)")
    await driver.execute("INSERT INTO sale_lines (sale_id, line_index, type, combo_id, quantity, unit_price_cents) VALUES ('immutable-sale', 0, 'combo', 'immutable-combo', 1, 0)")
    await driver.execute("INSERT INTO sale_line_components (sale_id, line_index, component_index, product_id, quantity) VALUES ('immutable-sale', 0, 0, 'product-1', 1)")
    await driver.execute("INSERT INTO lots (id, product_id, expiry_date, unit_cost_cents, received_at) VALUES ('immutable-lot', 'product-1', '2027-01-31', 1, '2026-12-09T12:00:00.000Z')")
    await driver.execute("INSERT INTO stock_movements (id, product_id, lot_id, occurred_at, user_id, type, quantity, sale_id) VALUES ('immutable-movement', 'product-1', 'immutable-lot', '2026-12-09T12:01:00.000Z', 'seller-1', 'sale', 1, 'immutable-sale')")
    await driver.execute("INSERT INTO sale_line_movements (sale_id, line_index, movement_id) VALUES ('immutable-sale', 0, 'immutable-movement')")

    await expect(driver.execute("UPDATE sales SET total_cents = 1 WHERE id = 'immutable-sale'")).rejects.toThrow()
    await expect(driver.execute("DELETE FROM sales WHERE id = 'immutable-sale'")).rejects.toThrow()
    await expect(driver.execute("UPDATE sale_line_components SET quantity = 2 WHERE sale_id = 'immutable-sale'")).rejects.toThrow()
    await expect(driver.execute("DELETE FROM sale_line_movements WHERE sale_id = 'immutable-sale'")).rejects.toThrow()
  })

  it('aplica una migración posterior y conserva filas existentes', async () => {
    await applyMigrations(driver)
    await driver.execute("INSERT INTO categories (id, name, expiry_alert_days) VALUES ('cat-1', 'Bebidas', 7)")
    const testV5: Migration = {
      version: 5,
      sql: "ALTER TABLE categories ADD COLUMN migration_note TEXT NOT NULL DEFAULT 'v4';",
    }

    await applyMigrations(driver, [...migrations, testV5])

    const version = await driver.query<{ user_version: number }>('PRAGMA user_version')
    const category = await driver.query<{ id: string; migration_note: string }>(
      'SELECT id, migration_note FROM categories WHERE id = ?', ['cat-1'],
    )
    expect(version[0]?.user_version).toBe(5)
    expect(category).toEqual([{ id: 'cat-1', migration_note: 'v4' }])
  })

  it('rechaza un lote cuyo producto no existe', async () => {
    await applyMigrations(driver)

    await expect(driver.execute(`
      INSERT INTO lots (id, product_id, expiry_date, unit_cost_cents, received_at)
      VALUES ('lot-1', 'missing-product', '2027-01-31', 100, '2026-12-09T12:00:00.000Z')
    `)).rejects.toThrow()
  })

  it('usa CASCADE en relaciones hijas y RESTRICT en referencias a entidades', async () => {
    await applyMigrations(driver)

    const cascadedChildren = ['combo_components', 'purchase_lines', 'sale_lines', 'sale_line_components']
    for (const table of cascadedChildren) {
      const foreignKeys = await driver.query<{ on_delete: string }>(`PRAGMA foreign_key_list('${table}')`)
      expect(foreignKeys.some(({ on_delete }) => on_delete === 'CASCADE')).toBe(true)
    }
    const imageForeignKeys = await driver.query<{ on_delete: string }>("PRAGMA foreign_key_list('product_images')")
    expect(imageForeignKeys[0]?.on_delete).toBe('RESTRICT')
  })

  it('rechaza unidades por presentación menores que dos', async () => {
    await applyMigrations(driver)
    await seedProductAndSale()

    await expect(driver.execute(`
      INSERT INTO product_presentations (id, product_id, name, units_per_presentation, price_cents, active)
      VALUES ('presentation-1', 'product-1', 'Caja', 1, 100, 1)
    `)).rejects.toThrow()
  })

  it('rechaza precios negativos', async () => {
    await applyMigrations(driver)
    await driver.execute("INSERT INTO categories (id, name, expiry_alert_days) VALUES ('cat-1', 'Bebidas', 7)")

    await expect(driver.execute(`
      INSERT INTO products (id, name, category_id, price_cents, cost_cents, min_stock, is_favorite, active)
      VALUES ('product-1', 'Ron', 'cat-1', -1, 0, 0, 0, 1)
    `)).rejects.toThrow()
  })

  it('rechaza una línea de presentación sin presentation_id', async () => {
    await applyMigrations(driver)
    await seedProductAndSale()

    await expect(driver.execute(`
      INSERT INTO sale_lines (
        sale_id, line_index, type, product_id, presentation_id, quantity,
        units_per_presentation, unit_price_cents
      ) VALUES ('sale-1', 0, 'presentation', 'product-1', NULL, 1, 12, 15000)
    `)).rejects.toThrow()
  })

  it('rechaza un pago QR con vuelto', async () => {
    await applyMigrations(driver)
    await seedProductAndSession()

    await expect(driver.execute(`
      INSERT INTO sales (
        id, cash_session_id, seller_id, total_cents, payment_type,
        received_cents, change_cents, receipt_confirmed, created_at
      ) VALUES ('sale-qr-change', 'session-1', 'seller-1', 10000, 'qr', NULL, 1, 1,
        '2026-12-09T12:01:00.000Z')
    `)).rejects.toThrow()
  })

  it('convierte la imagen del contrato base64 al BLOB y de vuelta sin pérdida', async () => {
    const original = Uint8Array.from({ length: 30 * 1024 }, (_, index) => index % 256)
    const dataBase64 = encodeImageBase64(original)
    const restored = decodeImageBase64(dataBase64)

    expect(restored).toEqual(original)
  })

  async function seedProductAndSale() {
    await seedProductAndSession()
    await driver.execute(`
      INSERT INTO sales (
        id, cash_session_id, seller_id, total_cents, payment_type,
        received_cents, change_cents, receipt_confirmed, created_at
      ) VALUES ('sale-1', 'session-1', 'seller-1', 10000, 'qr', NULL, NULL, 1,
        '2026-12-09T12:01:00.000Z')
    `)
  }

  async function seedProductAndSession() {
    await driver.execute("INSERT INTO users (id, name, role, active, password_hash) VALUES ('seller-1', 'Vendedor', 'seller', 1, 'hash')")
    await driver.execute("INSERT INTO categories (id, name, expiry_alert_days) VALUES ('cat-1', 'Bebidas', 7)")
    await driver.execute("INSERT INTO products (id, name, category_id, price_cents, cost_cents, min_stock, is_favorite, active) VALUES ('product-1', 'Ron', 'cat-1', 15000, 7000, 0, 0, 1)")
    await driver.execute("INSERT INTO cash_sessions (id, seller_id, opened_at, opening_float_cents) VALUES ('session-1', 'seller-1', '2026-12-09T12:00:00.000Z', 0)")
  }
})
