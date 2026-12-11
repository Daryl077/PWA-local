// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest'
import { applyMigrations, migrations, readUserVersion } from './migrations'
import { MemoryDriver } from './memory-driver'
import { SqliteStorage } from './sqlite-storage'

const drivers: MemoryDriver[] = []

afterEach(async () => {
  await Promise.all(drivers.splice(0).map((driver) => driver.close()))
})

describe('migración v4 de compras por paquete', () => {
  it('rellena line_total_cents con quantity × unit_cost_cents en compras existentes', async () => {
    const driver = await MemoryDriver.open()
    drivers.push(driver)

    await applyMigrations(
      driver,
      migrations.filter((migration) => migration.version <= 3),
    )
    await expect(readUserVersion(driver)).resolves.toBe(3)

    await driver.execute(
      `INSERT INTO users (id, name, role, active, password_hash) VALUES (?, ?, ?, ?, ?)`,
      ['owner-1', 'Dueño', 'owner', 1, 'hash'],
    )
    await driver.execute(
      `INSERT INTO categories (id, name, expiry_alert_days) VALUES (?, ?, ?)`,
      ['category-1', 'Cervezas', 30],
    )
    await driver.execute(
      `INSERT INTO products (id, name, category_id, price_cents, cost_cents, min_stock, is_favorite, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['product-1', 'Paceña', 'category-1', 1500, 1000, 0, 0, 1],
    )
    await driver.execute(
      `INSERT INTO suppliers (id, name, phone, order_channel, notes, active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      ['supplier-1', 'Distribuidora', '70000000', 'WhatsApp', '', 1],
    )
    await driver.execute(
      `INSERT INTO lots (id, product_id, expiry_date, unit_cost_cents, received_at)
       VALUES (?, ?, ?, ?, ?)`,
      ['lot-1', 'product-1', '2027-12-31', 5000, '2026-11-01T10:00:00.000Z'],
    )
    await driver.execute(
      `INSERT INTO purchases (id, supplier_id, payment_term, due_date, total_cents, paid_cents, notes, user_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['purchase-1', 'supplier-1', 'cash', null, 15000, 15000, '', 'owner-1', '2026-11-01T10:00:00.000Z'],
    )
    await driver.execute(
      `INSERT INTO purchase_lines (purchase_id, line_index, product_id, lot_id, quantity, unit_cost_cents, expiry_date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['purchase-1', 0, 'product-1', 'lot-1', 3, 5000, '2027-12-31'],
    )

    await expect(applyMigrations(driver)).resolves.toEqual([4])
    await expect(readUserVersion(driver)).resolves.toBe(4)

    const [line] = await driver.query<{ line_total_cents: number }>(
      'SELECT line_total_cents FROM purchase_lines WHERE purchase_id = ?',
      ['purchase-1'],
    )
    expect(line?.line_total_cents).toBe(15000)

    const storage = new SqliteStorage(driver)
    await expect(storage.repositories.purchases.get('purchase-1')).resolves.toMatchObject({
      totalCents: 15000,
      lines: [
        {
          quantity: 3,
          unitCostCents: 5000,
          lineTotalCents: 15000,
          expiryDate: '2027-12-31',
        },
      ],
    })
  })
})
