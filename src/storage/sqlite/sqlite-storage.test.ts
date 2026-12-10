// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryDriver } from './memory-driver'
import { decodeImageBase64, encodeImageBase64 } from './image-bytes'
import { applyMigrations, migrations, type Migration } from './migrations'

describe('esquema y migraciones SQLite', () => {
  let driver: MemoryDriver

  beforeEach(async () => {
    driver = await MemoryDriver.open()
  })

  afterEach(async () => {
    await driver.close()
  })

  it('migra una base nueva a v1 con todas las tablas y claves foráneas activas', async () => {
    await applyMigrations(driver)

    const version = await driver.query<{ user_version: number }>('PRAGMA user_version')
    const foreignKeys = await driver.query<{ foreign_keys: number }>('PRAGMA foreign_keys')
    const tables = await driver.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )

    expect(version[0]?.user_version).toBe(1)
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

  it('aplica una migración v2 de prueba y conserva filas de v1', async () => {
    await applyMigrations(driver)
    await driver.execute("INSERT INTO categories (id, name, expiry_alert_days) VALUES ('cat-1', 'Bebidas', 7)")
    const testV2: Migration = {
      version: 2,
      sql: "ALTER TABLE categories ADD COLUMN migration_note TEXT NOT NULL DEFAULT 'v2';",
    }

    await applyMigrations(driver, [...migrations, testV2])

    const version = await driver.query<{ user_version: number }>('PRAGMA user_version')
    const category = await driver.query<{ id: string; migration_note: string }>(
      'SELECT id, migration_note FROM categories WHERE id = ?', ['cat-1'],
    )
    expect(version[0]?.user_version).toBe(2)
    expect(category).toEqual([{ id: 'cat-1', migration_note: 'v2' }])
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
