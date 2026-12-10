import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it, beforeEach } from 'vitest'
import type { StorageSnapshot } from '../contracts/storage'
import { StorageImpl } from './storage'
import { runStorageContractTests } from './storage-contract-tests'

runStorageContractTests('Dexie', async () => {
  const storage = new StorageImpl()
  await storage.db.delete()
  await storage.db.open()
  return storage
}, async (storage) => {
  const implementation = storage as StorageImpl
  implementation.db.close()
})

describe('StorageImpl (Integration)', () => {
  let storage: StorageImpl

  beforeEach(async () => {
    storage = new StorageImpl()
    await storage.db.open()
    await storage.db.settings.clear()
    await storage.db.categories.clear()
    await storage.db.products.clear()
    await storage.db.lots.clear()
    await storage.db.suppliers.clear()
    await storage.db.purchases.clear()
    await storage.db.supplierPayments.clear()
    await storage.db.customers.clear()
    await storage.db.customerPayments.clear()
    await storage.db.users.clear()
    await storage.db.stockMovements.clear()
    await storage.db.sales.clear()
    await storage.db.cashSessions.clear()
    await storage.db.cashExpenses.clear()
  })

  afterEach(() => {
    storage.db.close()
  })

  it('permite guardar y recuperar un ajuste (CRUD básico)', async () => {
    const id = crypto.randomUUID()
    const setting = { id, value: { theme: 'dark' } }

    await storage.repositories.settings.put(setting)
    const retrieved = await storage.repositories.settings.get(id)

    expect(retrieved).toEqual(setting)
  })

  it('está abierta la base de datos', async () => {
    expect(storage.db.isOpen()).toBe(true)
  })

  it('asegura la atomicidad en una transacción', async () => {
    const id1 = crypto.randomUUID()
    const setting1 = { id: id1, value: 'A' }
    const id2 = crypto.randomUUID()
    const setting2 = { id: id2, value: 'B' }

    try {
      await storage.transaction(async (repos) => {
        await repos.settings.put(setting1)
        await repos.settings.put(setting2)
        throw new Error('Simulated failure')
      })
    } catch (e) {
      expect(e).toBeDefined()
    }

    const r1 = await storage.repositories.settings.get(id1)
    const r2 = await storage.repositories.settings.get(id2)

    expect(r1).toBeUndefined()
    expect(r2).toBeUndefined()
  })

  describe('delete de Repository', () => {
    it('elimina una categoría por id', async () => {
      const category = { id: crypto.randomUUID(), name: 'Cervezas', expiryAlertDays: 30 }

      await storage.repositories.categories.put(category)
      await storage.repositories.categories.delete(category.id)

      await expect(storage.repositories.categories.get(category.id)).resolves.toBeUndefined()
      await expect(storage.repositories.categories.list()).resolves.toEqual([])
    })

    it('elimina un producto por id', async () => {
      const product = {
        id: crypto.randomUUID(),
        name: 'Cerveza 620 ml',
        categoryId: crypto.randomUUID(),
        priceCents: 1500,
        costCents: 900,
        minStock: 6,
        isFavorite: false,
        active: true,
      }

      await storage.repositories.products.put(product)
      await storage.repositories.products.delete(product.id)

      await expect(storage.repositories.products.get(product.id)).resolves.toBeUndefined()
      await expect(storage.repositories.products.list()).resolves.toEqual([])
    })

    it('elimina un lote por id', async () => {
      const lot = {
        id: crypto.randomUUID(),
        productId: crypto.randomUUID(),
        expiryDate: '2026-12-10',
        unitCostCents: 900,
        receivedAt: '2026-11-08T12:00:00.000Z',
      }

      await storage.repositories.lots.put(lot)
      await storage.repositories.lots.delete(lot.id)

      await expect(storage.repositories.lots.get(lot.id)).resolves.toBeUndefined()
      await expect(storage.repositories.lots.list()).resolves.toEqual([])
    })
  })

  describe('Dexie v2: tablas de proveedores y compras', () => {
    it('permite guardar y recuperar un proveedor (suppliers)', async () => {
      const supplier = {
        id: crypto.randomUUID(),
        name: 'Distribuidora Central',
        phone: '+59177712345',
        orderChannel: 'WhatsApp',
        notes: 'Entrega lunes y jueves',
        active: true,
      }

      await storage.repositories.suppliers.put(supplier)
      const retrieved = await storage.repositories.suppliers.get(supplier.id)

      expect(retrieved).toEqual(supplier)
    })

    it('permite guardar y recuperar una compra (purchases)', async () => {
      const purchase = {
        id: crypto.randomUUID(),
        supplierId: crypto.randomUUID(),
        paymentTerm: 'credit' as const,
        dueDate: '2027-01-15',
        lines: [],
        totalCents: 500000,
        paidCents: 100000,
        notes: 'Primera entrega',
        userId: crypto.randomUUID(),
        createdAt: '2026-11-30T12:00:00.000Z',
      }

      await storage.repositories.purchases.put(purchase)
      const retrieved = await storage.repositories.purchases.get(purchase.id)

      expect(retrieved).toEqual(purchase)
    })

    it('permite agregar un pago a proveedor (supplierPayments, append-only)', async () => {
      const payment = {
        id: crypto.randomUUID(),
        purchaseId: crypto.randomUUID(),
        supplierId: crypto.randomUUID(),
        amountCents: 50000,
        note: 'Abono parcial',
        userId: crypto.randomUUID(),
        paidAt: '2026-11-30T12:00:00.000Z',
      }

      await storage.repositories.supplierPayments.add(payment)
      const all = await storage.repositories.supplierPayments.list()

      expect(all).toContainEqual(payment)
    })

    it('incluye las tablas v2 en transacciones', async () => {
      const supplierId = crypto.randomUUID()
      const purchaseId = crypto.randomUUID()

      await storage.transaction(async (repos) => {
        await repos.suppliers.put({
          id: supplierId,
          name: 'Test',
          phone: '',
          orderChannel: '',
          notes: '',
          active: true,
        })
        await repos.purchases.put({
          id: purchaseId,
          supplierId,
          paymentTerm: 'cash' as const,
          lines: [],
          totalCents: 10000,
          paidCents: 10000,
          notes: '',
          userId: crypto.randomUUID(),
          createdAt: '2026-11-30T12:00:00.000Z',
        })
      })

      const supplier = await storage.repositories.suppliers.get(supplierId)
      const purchase = await storage.repositories.purchases.get(purchaseId)

      expect(supplier).toBeDefined()
      expect(purchase).toBeDefined()
    })

    it('datos de v1 sobreviven al abrir con v4', async () => {
      // Cerramos y borramos para simular una BD creada originalmente con v1
      storage.db.close()
      await Dexie.delete('licoreria-db')

      const v1Db = new Dexie('licoreria-db')
      v1Db.version(1).stores({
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
      await v1Db.open()

      const categoryId = crypto.randomUUID()
      const category = { id: categoryId, name: 'Cervezas', expiryAlertDays: 30 }
      await v1Db.table('categories').put(category)

      const settingId = crypto.randomUUID()
      const setting = { id: settingId, value: { migrationTest: true } }
      await v1Db.table('settings').put(setting)
      v1Db.close()

      // Abrimos la base existente usando StorageImpl (v4)
      const storage2 = new StorageImpl()
      await storage2.db.open()
      expect(storage2.db.verno).toBe(4)

      // Los datos de v1 siguen ahí
      const cat = await storage2.repositories.categories.get(categoryId)
      expect(cat).toEqual(category)

      const set = await storage2.repositories.settings.get(settingId)
      expect(set).toEqual(setting)

      // Las tablas nuevas están disponibles y vacías
      const suppliers = await storage2.repositories.suppliers.list()
      expect(suppliers).toEqual([])
      await expect(storage2.repositories.presentations.list()).resolves.toEqual([])
      await expect(storage2.repositories.combos.list()).resolves.toEqual([])
      await expect(storage2.repositories.productImages.list()).resolves.toEqual([])

      storage2.db.close()
    })

    it('datos de v2 sobreviven al migrar a v4', async () => {
      storage.db.close()
      await Dexie.delete('licoreria-db')

      const v2Db = new Dexie('licoreria-db')
      v2Db.version(1).stores({
        users: 'id', categories: 'id', products: 'id', lots: 'id',
        stockMovements: 'id', sales: 'id', cashSessions: 'id', cashExpenses: 'id', settings: 'id',
      })
      v2Db.version(2).stores({ suppliers: 'id', purchases: 'id', supplierPayments: 'id' })
      await v2Db.open()

      const supplier = {
        id: 'supplier-v2', name: 'Proveedor de v2', phone: '', orderChannel: '', notes: '', active: true,
      }
      const sale = {
        id: 'sale-v2', cashSessionId: 'session-v2', sellerId: 'seller-v2', lines: [], totalCents: 0,
        payment: { type: 'cash', receivedCents: 0, changeCents: 0 },
        createdAt: '2026-12-07T10:00:00.000Z',
      }
      await v2Db.table('suppliers').put(supplier)
      await v2Db.table('sales').put(sale)
      v2Db.close()

      const migratedStorage = new StorageImpl()
      await migratedStorage.db.open()

      expect(migratedStorage.db.verno).toBe(4)
      await expect(migratedStorage.repositories.suppliers.get(supplier.id)).resolves.toEqual(supplier)
      await expect(migratedStorage.repositories.sales.list()).resolves.toEqual([sale])
      await expect(migratedStorage.repositories.presentations.list()).resolves.toEqual([])
      await expect(migratedStorage.repositories.combos.list()).resolves.toEqual([])
      await expect(migratedStorage.repositories.productImages.list()).resolves.toEqual([])

      migratedStorage.db.close()
    })

    it('preserva sin uso las tablas de clientes de v3 al migrar a v4', async () => {
      storage.db.close()
      await Dexie.delete('licoreria-db')
      const v3Db = new Dexie('licoreria-db')
      v3Db.version(1).stores({
        users: 'id', categories: 'id', products: 'id', lots: 'id', stockMovements: 'id',
        sales: 'id', cashSessions: 'id', cashExpenses: 'id', settings: 'id',
      })
      v3Db.version(2).stores({ suppliers: 'id', purchases: 'id', supplierPayments: 'id' })
      v3Db.version(3).stores({ customers: 'id', customerPayments: 'id' })
      await v3Db.open()
      await v3Db.table('customers').put({ id: 'legacy-customer', name: 'Legado' })
      v3Db.close()

      const migratedStorage = new StorageImpl()
      await migratedStorage.db.open()
      expect(migratedStorage.db.verno).toBe(4)
      await expect(migratedStorage.db.table('customers').get('legacy-customer')).resolves.toEqual({
        id: 'legacy-customer', name: 'Legado',
      })
      expect(migratedStorage.db.tables.map((table) => table.name)).toContain('customers')
      expect(migratedStorage.repositories).not.toHaveProperty('customers')
      expect(migratedStorage.repositories).not.toHaveProperty('customerPayments')
      migratedStorage.db.close()
    })

    it('incluye los repositorios nuevos en transacciones atómicas', async () => {
      const presentation = {
        id: 'presentation-tx', productId: 'product-tx', name: 'Caja x12',
        unitsPerPresentation: 12, priceCents: 15000, active: true,
      }
      const combo = {
        id: 'combo-tx', name: 'Combo', priceCents: 9000, active: true,
        components: [{ productId: 'product-tx', quantity: 2 }],
      }
      const productImage = {
        id: 'image-tx', productId: 'product-tx', mimeType: 'image/jpeg' as const,
        dataBase64: '/9j/4AAQSkZJRg==', createdAt: '2026-12-07T10:00:00.000Z',
      }
      await storage.transaction(async (repos) => {
        await repos.presentations.put(presentation)
        await repos.combos.put(combo)
        await repos.productImages.put(productImage)
      })
      await expect(storage.repositories.presentations.get(presentation.id)).resolves.toEqual(presentation)
      await expect(storage.repositories.combos.get(combo.id)).resolves.toEqual(combo)
      await expect(storage.repositories.productImages.get(productImage.id)).resolves.toEqual(productImage)
    })
  })

  describe('instantáneas de almacenamiento (RNF-PLA-06)', () => {
    async function seedAllTables(): Promise<void> {
      const category = { id: crypto.randomUUID(), name: 'Cervezas', expiryAlertDays: 30 }
      const product = {
        id: crypto.randomUUID(),
        name: 'Cerveza 620 ml',
        categoryId: category.id,
        priceCents: 1500,
        costCents: 900,
        minStock: 6,
        isFavorite: false,
        active: true,
      }
      const lot = {
        id: crypto.randomUUID(),
        productId: product.id,
        expiryDate: '2026-12-10',
        unitCostCents: 900,
        receivedAt: '2026-11-08T12:00:00.000Z',
      }
      const seller = {
        id: crypto.randomUUID(),
        name: 'Vendedor',
        role: 'seller' as const,
        active: true,
        passwordHash: 'hash-de-prueba',
      }
      const cashSession = {
        id: crypto.randomUUID(),
        sellerId: seller.id,
        openedAt: '2026-11-30T12:00:00.000Z',
        openingFloatCents: 50000,
      }
      const sale = {
        id: crypto.randomUUID(),
        cashSessionId: cashSession.id,
        sellerId: seller.id,
        lines: [
          {
            type: 'product' as const,
            productId: product.id,
            lotId: lot.id,
            quantity: 1,
            unitPriceCents: 1500,
            unitCostCents: 900,
            stockMovementIds: ['sale-movement'],
          },
        ],
        totalCents: 1500,
        payment: { type: 'cash' as const, receivedCents: 2000, changeCents: 500 },
        createdAt: '2026-11-30T12:05:00.000Z',
      }
      const supplier = {
        id: crypto.randomUUID(),
        name: 'Distribuidora Central',
        phone: '+59177712345',
        orderChannel: 'WhatsApp',
        notes: '',
        active: true,
      }
      const purchase = {
        id: crypto.randomUUID(),
        supplierId: supplier.id,
        paymentTerm: 'credit' as const,
        dueDate: '2027-01-15',
        lines: [],
        totalCents: 500000,
        paidCents: 100000,
        notes: '',
        userId: seller.id,
        createdAt: '2026-11-30T12:00:00.000Z',
      }

      await storage.repositories.users.put(seller)
      await storage.repositories.categories.put(category)
      await storage.repositories.products.put(product)
      await storage.repositories.lots.put(lot)
      await storage.repositories.stockMovements.add({
        id: 'sale-movement',
        productId: product.id,
        lotId: lot.id,
        occurredAt: '2026-11-08T12:00:00.000Z',
        userId: seller.id,
        type: 'sale',
        quantity: 12,
        saleId: sale.id,
      })
      await storage.repositories.sales.add(sale)
      await storage.repositories.cashSessions.put(cashSession)
      await storage.repositories.cashExpenses.add({
        id: crypto.randomUUID(),
        cashSessionId: cashSession.id,
        amountCents: 1000,
        description: 'Hielo',
        createdAt: '2026-11-30T12:10:00.000Z',
      })
      await storage.repositories.settings.put({ id: crypto.randomUUID(), value: { theme: 'dark' } })
      await storage.repositories.suppliers.put(supplier)
      await storage.repositories.purchases.put(purchase)
      await storage.repositories.supplierPayments.add({
        id: crypto.randomUUID(),
        purchaseId: purchase.id,
        supplierId: supplier.id,
        amountCents: 50000,
        note: 'Abono parcial',
        userId: seller.id,
        paidAt: '2026-11-30T12:00:00.000Z',
      })
      await storage.repositories.presentations.put({
        id: crypto.randomUUID(), productId: product.id, name: 'Caja x12',
        unitsPerPresentation: 12, priceCents: 15000, active: true,
      })
      await storage.repositories.combos.put({
        id: crypto.randomUUID(), name: 'Combo', priceCents: 9000, active: true,
        components: [{ productId: product.id, quantity: 2 }],
      })
      await storage.repositories.productImages.put({
        id: crypto.randomUUID(), productId: product.id, mimeType: 'image/jpeg',
        dataBase64: '/9j/4AAQSkZJRg==', createdAt: '2026-11-30T12:20:00.000Z',
      })
    }

    it('exporta y restaura todas las tablas sin perder datos', async () => {
      await seedAllTables()

      const snapshot = await storage.exportSnapshot()
      await storage.restoreSnapshot(snapshot)

      await expect(storage.exportSnapshot()).resolves.toEqual(snapshot)
    })

    it('restaurar elimina datos que no estaban en la instantánea, también en tablas append-only', async () => {
      await seedAllTables()
      const snapshot = await storage.exportSnapshot()

      await storage.repositories.categories.put({
        id: crypto.randomUUID(),
        name: 'Categoría agregada después',
        expiryAlertDays: 10,
      })
      await storage.repositories.sales.add({
        id: crypto.randomUUID(),
        cashSessionId: crypto.randomUUID(),
        sellerId: crypto.randomUUID(),
        lines: [],
        totalCents: 0,
        payment: { type: 'qr', receiptConfirmed: true },
        createdAt: '2026-12-01T12:00:00.000Z',
      })

      await storage.restoreSnapshot(snapshot)

      await expect(storage.exportSnapshot()).resolves.toEqual(snapshot)
    })

    it('si la restauración falla a mitad, los datos anteriores quedan intactos', async () => {
      await seedAllTables()
      await storage.repositories.categories.put({
        id: crypto.randomUUID(),
        name: 'Categoría anterior',
        expiryAlertDays: 10,
      })
      const before = await storage.exportSnapshot()
      const [user] = before.users
      if (!user) throw new Error('La instantánea de prueba no tiene usuarios.')

      const invalidSnapshot: StorageSnapshot = {
        ...before,
        users: [user, { ...user }],
      }

      await expect(storage.restoreSnapshot(invalidSnapshot)).rejects.toThrow()
      await expect(storage.exportSnapshot()).resolves.toEqual(before)
    })
  })
})
