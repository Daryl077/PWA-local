// @vitest-environment node
// Web Crypto (crypto.subtle) y fake-indexeddb no existen en jsdom.
import 'fake-indexeddb/auto'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AuthService, InventoryService, PurchasesService } from '../../../contracts/services'
import { InventoryServiceImpl } from '../../inventory'
import { MemoryStorage } from '../testing/memory-storage'
import { PurchasesServiceImpl } from './purchases-service'
import { StorageImpl } from '../../../../src/storage/storage'

function createTestAuth(role: 'owner' | 'seller'): AuthService {
  const user = {
    id: role === 'owner' ? 'owner-user-id' : 'seller-user-id',
    name: role === 'owner' ? 'Don Mario' : 'Carlos Vendedor',
    role,
    active: true,
  }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {},
    lock: () => {},
    can: (action) => {
      if (role === 'owner') return true
      return action === 'sell' || action === 'view_stock' || action === 'open_own_cash'
    },
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

describe('PurchasesServiceImpl (RF-COM-01, RF-COM-03, RF-COM-07, R-11)', () => {
  let storage: MemoryStorage
  let storageImpl: StorageImpl
  let ownerAuth: AuthService
  let sellerAuth: AuthService
  let inventory: InventoryService
  let ownerService: PurchasesService
  let sellerService: PurchasesService
  let productId1: string
  let productId2: string

  beforeEach(async () => {
    storage = new MemoryStorage()
    storageImpl = new StorageImpl()
    await storageImpl.db.open()
    await storageImpl.db.settings.clear()
    await storageImpl.db.categories.clear()
    await storageImpl.db.products.clear()
    await storageImpl.db.lots.clear()
    await storageImpl.db.suppliers.clear()
    await storageImpl.db.purchases.clear()
    await storageImpl.db.supplierPayments.clear()
    await storageImpl.db.users.clear()
    await storageImpl.db.stockMovements.clear()
    await storageImpl.db.sales.clear()
    await storageImpl.db.cashSessions.clear()
    await storageImpl.db.cashExpenses.clear()
    ownerAuth = createTestAuth('owner')
    sellerAuth = createTestAuth('seller')
    inventory = new InventoryServiceImpl(storage, ownerAuth, {
      now: () => '2026-11-01T10:00:00.000Z',
      newId: (() => {
        let count = 0
        return () => `inv-id-${++count}`
      })(),
    })

    ownerService = new PurchasesServiceImpl(storage, ownerAuth, inventory, {
      now: () => '2026-11-01T10:00:00.000Z',
      newId: (() => {
        let count = 0
        return () => `test-id-${++count}`
      })(),
    })

    sellerService = new PurchasesServiceImpl(storage, sellerAuth, inventory, {
      now: () => '2026-11-01T10:00:00.000Z',
    })

    const cat = await inventory.createCategory({ name: 'Cervezas', expiryAlertDays: 30 })
    if (!cat.ok) throw new Error('Failed to create category')

    const p1 = await inventory.createProduct({
      name: 'Paceña 620ml',
      categoryId: cat.value.id,
      priceCents: 1500,
      costCents: 1000,
      minStock: 10,
      isFavorite: true,
      active: true,
    })
    if (!p1.ok) throw new Error('Failed to create product 1')
    productId1 = p1.value.id

    const p2 = await inventory.createProduct({
      name: 'Huari 330ml',
      categoryId: cat.value.id,
      priceCents: 1200,
      costCents: 800,
      minStock: 5,
      isFavorite: false,
      active: true,
    })
    if (!p2.ok) throw new Error('Failed to create product 2')
    productId2 = p2.value.id
  })

  afterEach(() => {
    storageImpl.db.close()
  })

  describe('Control de acceso (R-11, manage_purchases)', () => {
    it('el vendedor no puede listar proveedores ni compras ni abonos', async () => {
      await ownerService.createSupplier({
        name: 'CBN',
        phone: '77712345',
        orderChannel: 'WhatsApp',
      })

      const suppliers = await sellerService.listSuppliers()
      expect(suppliers).toEqual([])

      const purchases = await sellerService.listPurchases()
      expect(purchases).toEqual([])

      const payments = await sellerService.listSupplierPayments()
      expect(payments).toEqual([])
    })

    it('el vendedor no puede crear ni actualizar proveedores', async () => {
      const resCreate = await sellerService.createSupplier({
        name: 'CBN',
        phone: '77712345',
        orderChannel: 'WhatsApp',
      })
      expect(resCreate.ok).toBe(false)
      if (!resCreate.ok) {
        expect(resCreate.error.code).toBe('NOT_AUTHORIZED')
      }

      const resUpdate = await sellerService.updateSupplier({
        id: 'sup-1',
        name: 'CBN Editado',
      })
      expect(resUpdate.ok).toBe(false)
      if (!resUpdate.ok) {
        expect(resUpdate.error.code).toBe('NOT_AUTHORIZED')
      }
    })

    it('el vendedor no puede registrar compras ni abonos', async () => {
      const resPurchase = await sellerService.registerPurchase({
        supplierId: 'sup-1',
        paymentTerm: 'cash',
        lines: [
          {
            productId: productId1,
            quantity: 10,
            expiryDate: '2027-06-01',
            unitCostCents: 1000,
          },
        ],
        userId: 'seller-user-id',
      })
      expect(resPurchase.ok).toBe(false)
      if (!resPurchase.ok) {
        expect(resPurchase.error.code).toBe('NOT_AUTHORIZED')
      }

      const resPayment = await sellerService.registerSupplierPayment({
        purchaseId: 'p-1',
        amountCents: 5000,
        userId: 'seller-user-id',
      })
      expect(resPayment.ok).toBe(false)
      if (!resPayment.ok) {
        expect(resPayment.error.code).toBe('NOT_AUTHORIZED')
      }
    })
  })

  describe('Directorio de proveedores (RF-COM-01)', () => {
    it('crea un proveedor con datos completos y lo lista', async () => {
      const result = await ownerService.createSupplier({
        name: 'Cervecería Boliviana Nacional',
        phone: '71234567',
        orderChannel: 'WhatsApp',
        notes: 'Preventista llega los martes',
        active: true,
      })

      expect(result.ok).toBe(true)
      if (!result.ok) return
      expect(result.value.name).toBe('Cervecería Boliviana Nacional')
      expect(result.value.phone).toBe('71234567')
      expect(result.value.orderChannel).toBe('WhatsApp')
      expect(result.value.notes).toBe('Preventista llega los martes')
      expect(result.value.active).toBe(true)

      const suppliers = await ownerService.listSuppliers()
      expect(suppliers).toHaveLength(1)
      expect(suppliers[0]?.id).toBe(result.value.id)
    })

    it('rechaza nombres de proveedor duplicados', async () => {
      await ownerService.createSupplier({
        name: 'Kohlberg',
        phone: '70011223',
        orderChannel: 'Llamada',
      })

      const duplicate = await ownerService.createSupplier({
        name: '  kohlberg  ',
        phone: '79999999',
        orderChannel: 'WhatsApp',
      })

      expect(duplicate.ok).toBe(false)
      if (!duplicate.ok) {
        expect(duplicate.error.what).toContain('Ya existe un proveedor con ese nombre')
      }
    })

    it('valida campos obligatorios al crear proveedor', async () => {
      const res1 = await ownerService.createSupplier({
        name: '   ',
        phone: '70011223',
        orderChannel: 'WhatsApp',
      })
      expect(res1.ok).toBe(false)

      const res2 = await ownerService.createSupplier({
        name: 'Distribuidora San Roque',
        phone: '   ',
        orderChannel: 'WhatsApp',
      })
      expect(res2.ok).toBe(false)

      const res3 = await ownerService.createSupplier({
        name: 'Distribuidora San Roque',
        phone: '70011223',
        orderChannel: '   ',
      })
      expect(res3.ok).toBe(false)
    })

    it('actualiza datos de un proveedor y desactiva', async () => {
      const created = await ownerService.createSupplier({
        name: 'Bodegas Aranjuez',
        phone: '76543210',
        orderChannel: 'Email',
      })
      if (!created.ok) return

      const updated = await ownerService.updateSupplier({
        id: created.value.id,
        phone: '76549999',
        orderChannel: 'WhatsApp',
        active: false,
      })

      expect(updated.ok).toBe(true)
      if (!updated.ok) return
      expect(updated.value.phone).toBe('76549999')
      expect(updated.value.orderChannel).toBe('WhatsApp')
      expect(updated.value.active).toBe(false)
    })
  })

  describe('Registro de compras (RF-COM-03, R-11)', () => {
    it('compra al contado: paidCents === totalCents e ingresa lotes con lotId', async () => {
      const sup = await ownerService.createSupplier({
        name: 'CBN',
        phone: '70000000',
        orderChannel: 'WhatsApp',
      })
      if (!sup.ok) return

      const purchaseRes = await ownerService.registerPurchase({
        supplierId: sup.value.id,
        paymentTerm: 'cash',
        lines: [
          {
            productId: productId1,
            quantity: 20,
            expiryDate: '2027-05-15',
            unitCostCents: 1000,
          },
          {
            productId: productId2,
            quantity: 10,
            expiryDate: '2027-06-20',
            unitCostCents: 800,
          },
        ],
        notes: 'Factura 1024',
        userId: 'owner-user-id',
      })

      expect(purchaseRes.ok).toBe(true)
      if (!purchaseRes.ok) return

      const p = purchaseRes.value
      expect(p.totalCents).toBe(28000)
      expect(p.paidCents).toBe(28000)
      expect(p.paymentTerm).toBe('cash')
      expect(p.dueDate).toBeUndefined()
      expect(p.lines).toHaveLength(2)

      expect(p.lines[0]?.lotId).toBeDefined()
      expect(p.lines[0]?.quantity).toBe(20)
      expect(p.lines[0]?.unitCostCents).toBe(1000)
      expect(p.lines[1]?.lotId).toBeDefined()
      expect(p.lines[1]?.quantity).toBe(10)

      const stock1 = await inventory.getStock(productId1, '2026-11-01')
      expect(stock1).toBe(20)
      const stock2 = await inventory.getStock(productId2, '2026-11-01')
      expect(stock2).toBe(10)
    })

    it('rechaza compra a proveedor inexistente o inactivo', async () => {
      const sup = await ownerService.createSupplier({
        name: 'Inactivo SRL',
        phone: '70000000',
        orderChannel: 'Llamada',
        active: false,
      })
      if (!sup.ok) return

      const resInactive = await ownerService.registerPurchase({
        supplierId: sup.value.id,
        paymentTerm: 'cash',
        lines: [
          {
            productId: productId1,
            quantity: 5,
            expiryDate: '2027-01-01',
            unitCostCents: 1000,
          },
        ],
        userId: 'owner-user-id',
      })
      expect(resInactive.ok).toBe(false)
      if (!resInactive.ok) {
        expect(resInactive.error.what).toContain('proveedor seleccionado está inactivo')
      }

      const resNotFound = await ownerService.registerPurchase({
        supplierId: 'non-existing-id',
        paymentTerm: 'cash',
        lines: [
          {
            productId: productId1,
            quantity: 5,
            expiryDate: '2027-01-01',
            unitCostCents: 1000,
          },
        ],
        userId: 'owner-user-id',
      })
      expect(resNotFound.ok).toBe(false)
    })
  })

  describe('Compras a crédito y abonos (RF-COM-07, R-11)', () => {
    it('ejemplo R-11: compra Bs 2.000 a 30 días, abono inicial Bs 500 y saldo Bs 1.500', async () => {
      const sup = await ownerService.createSupplier({
        name: 'Distribuidora Central',
        phone: '77788990',
        orderChannel: 'WhatsApp',
      })
      if (!sup.ok) return

      const purchaseRes = await ownerService.registerPurchase({
        supplierId: sup.value.id,
        paymentTerm: 'credit',
        dueDate: '2026-12-01',
        initialPaidCents: 50000,
        lines: [
          {
            productId: productId1,
            quantity: 200,
            expiryDate: '2027-10-01',
            unitCostCents: 1000,
          },
        ],
        notes: 'Crédito a 30 días acordado',
        userId: 'owner-user-id',
      })

      expect(purchaseRes.ok).toBe(true)
      if (!purchaseRes.ok) return

      const p = purchaseRes.value
      expect(p.totalCents).toBe(200000)
      expect(p.paidCents).toBe(50000)
      expect(p.dueDate).toBe('2026-12-01')

      const balance = p.totalCents - p.paidCents
      expect(balance).toBe(150000)

      const payments = await ownerService.listSupplierPayments(p.id)
      expect(payments).toHaveLength(1)
      expect(payments[0]?.amountCents).toBe(50000)
      expect(payments[0]?.note).toBe('Abono inicial')
    })

    it('registra abonos sucesivos, valida saldo pendiente y liquidación', async () => {
      const sup = await ownerService.createSupplier({
        name: 'Distribuidora Central 2',
        phone: '77788990',
        orderChannel: 'WhatsApp',
      })
      if (!sup.ok) return

      const purchaseRes = await ownerService.registerPurchase({
        supplierId: sup.value.id,
        paymentTerm: 'credit',
        dueDate: '2026-12-01',
        initialPaidCents: 50000,
        lines: [
          {
            productId: productId1,
            quantity: 200,
            expiryDate: '2027-10-01',
            unitCostCents: 1000,
          },
        ],
        userId: 'owner-user-id',
      })
      if (!purchaseRes.ok) return
      const purchaseId = purchaseRes.value.id

      // 1. Abono válido de Bs 1.000
      const payment1Res = await ownerService.registerSupplierPayment({
        purchaseId,
        amountCents: 100000,
        note: 'Segundo pago a cuenta',
        userId: 'owner-user-id',
      })
      expect(payment1Res.ok).toBe(true)

      // 2. Abono excesivo rechazado (saldo es 500 Bs, intentamos 600 Bs)
      const paymentExcess = await ownerService.registerSupplierPayment({
        purchaseId,
        amountCents: 60000,
        userId: 'owner-user-id',
      })
      expect(paymentExcess.ok).toBe(false)
      if (!paymentExcess.ok) {
        expect(paymentExcess.error.what).toContain('El abono supera el saldo pendiente')
      }

      // 3. Liquidación exacta con Bs 500
      const paymentFinal = await ownerService.registerSupplierPayment({
        purchaseId,
        amountCents: 50000,
        note: 'Liquidación final',
        userId: 'owner-user-id',
      })
      expect(paymentFinal.ok).toBe(true)

      // 4. Intento de abono cuando ya está pagado
      const paymentOver = await ownerService.registerSupplierPayment({
        purchaseId,
        amountCents: 1000,
        userId: 'owner-user-id',
      })
      expect(paymentOver.ok).toBe(false)
      if (!paymentOver.ok) {
        expect(paymentOver.error.what).toContain('Esta compra ya está totalmente pagada')
      }
    })

    it('exige dueDate para compras a crédito', async () => {
      const sup = await ownerService.createSupplier({
        name: 'Bodegas del Sur',
        phone: '77700011',
        orderChannel: 'WhatsApp',
      })
      if (!sup.ok) return

      const res = await ownerService.registerPurchase({
        supplierId: sup.value.id,
        paymentTerm: 'credit',
        lines: [
          {
            productId: productId1,
            quantity: 10,
            expiryDate: '2027-01-01',
            unitCostCents: 1000,
          },
        ],
        userId: 'owner-user-id',
      })

      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.what).toContain('Falta la fecha de vencimiento del crédito')
      }
    })

    it('no permite registrar abonos en compras al contado', async () => {
      const sup = await ownerService.createSupplier({
        name: 'Vinos del Valle',
        phone: '77700022',
        orderChannel: 'Llamada',
      })
      if (!sup.ok) return

      const purchaseRes = await ownerService.registerPurchase({
        supplierId: sup.value.id,
        paymentTerm: 'cash',
        lines: [
          {
            productId: productId1,
            quantity: 5,
            expiryDate: '2027-01-01',
            unitCostCents: 1000,
          },
        ],
        userId: 'owner-user-id',
      })
      if (!purchaseRes.ok) return

      const paymentRes = await ownerService.registerSupplierPayment({
        purchaseId: purchaseRes.value.id,
        amountCents: 1000,
        userId: 'owner-user-id',
      })
      expect(paymentRes.ok).toBe(false)
      if (!paymentRes.ok) {
        expect(paymentRes.error.what).toContain('Operación no permitida en compra al contado')
      }
    })
  })

  describe('Idempotencia de compras y abonos (P1-07)', () => {
    it('reintentar una compra con el mismo id no duplica compra, lotes ni movimientos', async () => {
      const supplier = await ownerService.createSupplier({
        name: 'Distribuidora única',
        phone: '70000000',
        orderChannel: 'WhatsApp',
      })
      if (!supplier.ok) throw new Error('No se pudo crear el proveedor de prueba')

      const input = {
        id: 'purchase-retry-1',
        supplierId: supplier.value.id,
        paymentTerm: 'cash' as const,
        lines: [{
          productId: productId1,
          quantity: 3,
          expiryDate: '2027-05-15',
          unitCostCents: 1000,
        }],
        userId: 'owner-user-id',
      }

      const first = await ownerService.registerPurchase(input)
      const retry = await ownerService.registerPurchase(input)

      expect(first.ok).toBe(true)
      expect(retry).toEqual(first)
      expect(await storage.purchases.list()).toHaveLength(1)
      expect(await storage.lots.list()).toHaveLength(1)
      expect(await storage.stockMovements.list()).toHaveLength(1)
    })

    it('reintentar un abono con el mismo id no vuelve a aumentar lo pagado', async () => {
      const supplier = await ownerService.createSupplier({
        name: 'Distribuidora a crédito',
        phone: '70000000',
        orderChannel: 'WhatsApp',
      })
      if (!supplier.ok) throw new Error('No se pudo crear el proveedor de prueba')

      const purchase = await ownerService.registerPurchase({
        id: 'purchase-credit-1',
        supplierId: supplier.value.id,
        paymentTerm: 'credit',
        dueDate: '2026-12-01',
        lines: [{
          productId: productId1,
          quantity: 10,
          expiryDate: '2027-05-15',
          unitCostCents: 1000,
        }],
        userId: 'owner-user-id',
      })
      if (!purchase.ok) throw new Error('No se pudo crear la compra a crédito')

      const input = {
        id: 'supplier-payment-retry-1',
        purchaseId: purchase.value.id,
        amountCents: 2000,
        userId: 'owner-user-id',
      }
      const first = await ownerService.registerSupplierPayment(input)
      const retry = await ownerService.registerSupplierPayment(input)

      expect(first.ok).toBe(true)
      expect(retry).toEqual(first)
      expect((await storage.purchases.get(purchase.value.id))?.paidCents).toBe(2000)
      expect(await storage.supplierPayments.list()).toHaveLength(1)
    })

    it('dos abonos concurrentes que superan el saldo solo aceptan uno', async () => {
      const realStorage = storageImpl
      await realStorage.repositories.suppliers.put({
        id: 'supplier-concurrent',
        name: 'Distribuidora concurrente',
        phone: '70000000',
        orderChannel: 'WhatsApp',
        notes: '',
        active: true,
      })
      await realStorage.repositories.categories.put({
        id: 'category-concurrent',
        name: 'Cervezas',
        expiryAlertDays: 30,
      })
      await realStorage.repositories.products.put({
        id: 'product-concurrent',
        name: 'Cerveza de prueba',
        categoryId: 'category-concurrent',
        priceCents: 1500,
        costCents: 1000,
        minStock: 0,
        isFavorite: false,
        active: true,
      })
      const realInventory = new InventoryServiceImpl(realStorage, ownerAuth, {
        now: () => '2026-11-01T10:00:00.000Z',
        newId: () => 'inventory-concurrent-id',
      })
      const realService = new PurchasesServiceImpl(realStorage, ownerAuth, realInventory, {
        now: () => '2026-11-01T10:00:00.000Z',
        newId: (() => {
          let count = 0
          return () => `concurrent-id-${++count}`
        })(),
      })
      const purchase = await realService.registerPurchase({
        id: 'purchase-concurrent',
        supplierId: 'supplier-concurrent',
        paymentTerm: 'credit',
        dueDate: '2026-12-01',
        lines: [{
          productId: 'product-concurrent',
          quantity: 10,
          expiryDate: '2027-05-15',
          unitCostCents: 1000,
        }],
        userId: 'owner-user-id',
      })
      if (!purchase.ok) throw new Error('No se pudo crear la compra concurrente')

      const results = await Promise.all([
        realService.registerSupplierPayment({
          id: 'payment-concurrent-1',
          purchaseId: purchase.value.id,
          amountCents: 6000,
          userId: 'owner-user-id',
        }),
        realService.registerSupplierPayment({
          id: 'payment-concurrent-2',
          purchaseId: purchase.value.id,
          amountCents: 6000,
          userId: 'owner-user-id',
        }),
      ])

      expect(results.filter((result) => result.ok)).toHaveLength(1)
      expect((await realStorage.repositories.purchases.get(purchase.value.id))?.paidCents).toBe(6000)
      expect(await realStorage.repositories.supplierPayments.list()).toHaveLength(1)
    })
  })

  describe('Atomicidad de compras (RF-COM-03)', () => {
    it('3.ª línea vencida sin aceptar → rollback: cero lotes, movimientos y compras', async () => {
      await storageImpl.repositories.suppliers.put({
        id: 'sup-cbn',
        name: 'CBN',
        phone: '70000000',
        orderChannel: 'WhatsApp',
        notes: '',
        active: true,
      })

      const storage = storageImpl
      const storageService = new InventoryServiceImpl(storage, ownerAuth, {
        now: () => '2026-11-01T10:00:00.000Z',
        newId: (() => {
          let count = 0
          return () => `inv-id-${++count}`
        })(),
      })
      const purchaseService = new PurchasesServiceImpl(
        storage,
        ownerAuth,
        storageService,
        {
          now: () => '2026-11-01T10:00:00.000Z',
          newId: (() => {
            let count = 0
            return () => `test-id-${++count}`
          })(),
        },
      )

      await storage.repositories.categories.put({
        id: 'cat-1',
        name: 'Cervezas',
        expiryAlertDays: 30,
      })
      await storage.repositories.products.put({
        id: 'prod-1',
        name: 'Paceña 620ml',
        categoryId: 'cat-1',
        priceCents: 1500,
        costCents: 1000,
        minStock: 10,
        isFavorite: true,
        active: true,
      })

      const res = await purchaseService.registerPurchase({
        supplierId: 'sup-cbn',
        paymentTerm: 'cash',
        lines: [
          {
            productId: 'prod-1',
            quantity: 10,
            expiryDate: '2027-05-15',
            unitCostCents: 1000,
          },
          {
            productId: 'prod-1',
            quantity: 5,
            expiryDate: '2027-06-20',
            unitCostCents: 1000,
          },
          {
            productId: 'prod-1',
            quantity: 5,
            expiryDate: '2025-01-01',
            unitCostCents: 1000,
          },
        ],
        notes: 'Compra con lote vencido',
        userId: 'owner-user-id',
      })

      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.error.code).toBe('PURCHASE_LOT_ALREADY_EXPIRED')
      }

      const lots = await storage.repositories.lots.list()
      expect(lots).toEqual([])
      const movements = await storage.repositories.stockMovements.list()
      expect(movements).toEqual([])
      const purchases = await storage.repositories.purchases.list()
      expect(purchases).toEqual([])
      const payments = await storage.repositories.supplierPayments.list()
      expect(payments).toEqual([])
    })

    it('compra válida: lotes, movimientos, compra y abono inicial persisten todo', async () => {
      await storageImpl.repositories.suppliers.put({
        id: 'sup-dist',
        name: 'Distribuidora Central',
        phone: '77788990',
        orderChannel: 'WhatsApp',
        notes: '',
        active: true,
      })

      const storage = storageImpl
      const storageService = new InventoryServiceImpl(storage, ownerAuth, {
        now: () => '2026-11-01T10:00:00.000Z',
        newId: (() => {
          let count = 0
          return () => `inv-id-${++count}`
        })(),
      })
      const purchaseService = new PurchasesServiceImpl(
        storage,
        ownerAuth,
        storageService,
        {
          now: () => '2026-11-01T10:00:00.000Z',
          newId: (() => {
            let count = 0
            return () => `test-id-${++count}`
          })(),
        },
      )

      await storage.repositories.categories.put({
        id: 'cat-1',
        name: 'Cervezas',
        expiryAlertDays: 30,
      })
      await storage.repositories.products.put({
        id: 'prod-1',
        name: 'Paceña 620ml',
        categoryId: 'cat-1',
        priceCents: 1500,
        costCents: 1000,
        minStock: 10,
        isFavorite: true,
        active: true,
      })

      const res = await purchaseService.registerPurchase({
        supplierId: 'sup-dist',
        paymentTerm: 'credit',
        dueDate: '2026-12-01',
        initialPaidCents: 5000,
        lines: [
          {
            productId: 'prod-1',
            quantity: 20,
            expiryDate: '2027-05-15',
            unitCostCents: 1000,
          },
          {
            productId: 'prod-1',
            quantity: 10,
            expiryDate: '2027-06-20',
            unitCostCents: 800,
          },
        ],
        notes: 'Compra válida a crédito',
        userId: 'owner-user-id',
      })

      expect(res.ok).toBe(true)
      if (!res.ok) return

      const purchase = res.value
      expect(purchase.totalCents).toBe(28000)
      expect(purchase.paidCents).toBe(5000)
      expect(purchase.paymentTerm).toBe('credit')
      expect(purchase.dueDate).toBe('2026-12-01')
      expect(purchase.lines).toHaveLength(2)

      const lots = await storage.repositories.lots.list()
      expect(lots).toHaveLength(2)

      const movements = await storage.repositories.stockMovements.list()
      expect(movements).toHaveLength(2)
      movements.forEach((m) => expect(m.type).toBe('receipt'))

      const purchases = await storage.repositories.purchases.list()
      expect(purchases).toHaveLength(1)
      expect(purchases[0]?.id).toBe(purchase.id)

      const payments = await storage.repositories.supplierPayments.list()
      expect(payments).toHaveLength(1)
      expect(payments[0]?.amountCents).toBe(5000)
      expect(payments[0]?.note).toBe('Abono inicial')
      expect(payments[0]?.purchaseId).toBe(purchase.id)
    })
  })
})
