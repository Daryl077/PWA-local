import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { runStorageContractTests } from './storage-contract-tests'
import { createTestSqliteStorage } from './sqlite/testing'
import { SqliteStorage } from './sqlite/sqlite-storage'

runStorageContractTests('SQLite en memoria', createTestSqliteStorage, async (storage) => {
  await (storage as SqliteStorage).close()
})

describe('eliminación en SqliteStorage', () => {
  let storage: SqliteStorage

  beforeEach(async () => {
    storage = await createTestSqliteStorage()
  })

  afterEach(async () => storage.close())

  it('elimina una categoría sin productos', async () => {
    const category = { id: 'category-delete', name: 'Cervezas', expiryAlertDays: 30 }
    await storage.repositories.categories.put(category)
    await storage.repositories.categories.delete(category.id)
    await expect(storage.repositories.categories.get(category.id)).resolves.toBeUndefined()
  })

  it('elimina un producto sin lotes', async () => {
    await storage.repositories.categories.put({ id: 'category-delete', name: 'Cervezas', expiryAlertDays: 30 })
    const product = {
      id: 'product-delete', name: 'Cerveza 620 ml', categoryId: 'category-delete',
      priceCents: 1500, costCents: 900, minStock: 6, isFavorite: false, active: true,
    }
    await storage.repositories.products.put(product)
    await storage.repositories.products.delete(product.id)
    await expect(storage.repositories.products.get(product.id)).resolves.toBeUndefined()
  })

  it('elimina un lote', async () => {
    await storage.repositories.categories.put({ id: 'category-delete', name: 'Cervezas', expiryAlertDays: 30 })
    await storage.repositories.products.put({
      id: 'product-delete', name: 'Cerveza 620 ml', categoryId: 'category-delete',
      priceCents: 1500, costCents: 900, minStock: 6, isFavorite: false, active: true,
    })
    const lot = {
      id: 'lot-delete', productId: 'product-delete', expiryDate: '2026-12-10',
      unitCostCents: 900, receivedAt: '2026-11-08T12:00:00.000Z',
    }
    await storage.repositories.lots.put(lot)
    await storage.repositories.lots.delete(lot.id)
    await expect(storage.repositories.lots.get(lot.id)).resolves.toBeUndefined()
  })
})
