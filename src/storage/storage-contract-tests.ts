import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Storage } from '../contracts/storage'

export function runStorageContractTests(
  name: string,
  createStorage: () => Promise<Storage>,
  closeStorage: (storage: Storage) => Promise<void>,
): void {
  describe(`contrato compartido de almacenamiento: ${name}`, () => {
    let storage: Storage

    beforeEach(async () => { storage = await createStorage() })
    afterEach(async () => { await closeStorage(storage) })

    it('guarda y recupera una configuración', async () => {
      const setting = { id: 'shared-setting', value: { theme: 'dark' } }
      await storage.repositories.settings.put(setting)
      await expect(storage.repositories.settings.get(setting.id)).resolves.toEqual(setting)
    })

    it('convierte cada entidad entre repositorio y almacenamiento sin perder campos', async () => {
      const user = { id: 'round-user', name: 'Vendedora', role: 'seller' as const, active: true, passwordHash: 'hash' }
      const category = { id: 'round-category', name: 'Bebidas', expiryAlertDays: 10 }
      const product = { id: 'round-product', name: 'Ron', categoryId: category.id, priceCents: 8000, costCents: 5000, minStock: 2, isFavorite: true, active: true }
      const lot = { id: 'round-lot', productId: product.id, expiryDate: '2027-01-31', unitCostCents: 5000, receivedAt: '2026-12-10T10:00:00.000Z' }
      const presentation = { id: 'round-presentation', productId: product.id, name: 'Caja', unitsPerPresentation: 12, priceCents: 80000, active: true }
      const combo = { id: 'round-combo', name: 'Combo', priceCents: 9000, active: true, components: [{ productId: product.id, quantity: 1 }] }
      const image = { id: 'round-image', productId: product.id, mimeType: 'image/jpeg' as const, dataBase64: '/9j/4AAQSkZJRg==', createdAt: '2026-12-10T10:00:00.000Z' }
      const session = { id: 'round-session', sellerId: user.id, openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 3000, closedAt: '2026-12-10T19:00:00.000Z', closing: { countedCents: 8000, expectedCents: 7000, differenceCents: 1000, explanation: 'Sobrante' } }
      const supplier = { id: 'round-supplier', name: 'Central', phone: '70000000', orderChannel: 'WhatsApp', notes: '', active: true }
      const purchase = { id: 'round-purchase', supplierId: supplier.id, paymentTerm: 'credit' as const, dueDate: '2027-01-15', lines: [{ productId: product.id, lotId: lot.id, quantity: 3, unitCostCents: 5000, lineTotalCents: 15000, expiryDate: lot.expiryDate }], totalCents: 15000, paidCents: 5000, notes: 'Abono', userId: user.id, createdAt: '2026-12-10T10:00:00.000Z' }
      const sale = { id: 'round-sale', cashSessionId: session.id, sellerId: user.id, lines: [{ type: 'product' as const, productId: product.id, lotId: lot.id, quantity: 1, unitPriceCents: 8000, unitCostCents: 5000, stockMovementIds: ['round-sale-movement'] }], totalCents: 8000, payment: { type: 'cash' as const, receivedCents: 10000, changeCents: 2000 }, createdAt: '2026-12-10T10:01:00.000Z' }
      const receipt = { id: 'round-receipt', productId: product.id, lotId: lot.id, occurredAt: '2026-12-10T10:00:00.000Z', userId: user.id, type: 'receipt' as const, quantity: 4 }
      const saleMovement = { id: 'round-sale-movement', productId: product.id, lotId: lot.id, occurredAt: sale.createdAt, userId: user.id, type: 'sale' as const, quantity: 1, saleId: sale.id }
      const expense = { id: 'round-expense', cashSessionId: session.id, amountCents: 1000, description: 'Agua', createdAt: sale.createdAt }
      const payment = { id: 'round-payment', purchaseId: purchase.id, supplierId: supplier.id, amountCents: 5000, note: 'Abono', userId: user.id, paidAt: sale.createdAt }
      const setting = { id: 'round-setting', value: { reminder: true } }

      await storage.transaction(async (repos) => {
        await repos.users.put(user); await repos.categories.put(category); await repos.products.put(product)
        await repos.suppliers.put(supplier); await repos.cashSessions.put(session); await repos.lots.put(lot)
        await repos.presentations.put(presentation); await repos.combos.put(combo); await repos.productImages.put(image)
        await repos.purchases.put(purchase); await repos.stockMovements.add(receipt); await repos.stockMovements.add(saleMovement)
        await repos.sales.add(sale); await repos.cashExpenses.add(expense); await repos.supplierPayments.add(payment)
        await repos.settings.put(setting)
      })

      await expect(storage.repositories.users.list()).resolves.toEqual([user])
      await expect(storage.repositories.categories.list()).resolves.toEqual([category])
      await expect(storage.repositories.products.list()).resolves.toEqual([product])
      await expect(storage.repositories.lots.list()).resolves.toEqual([lot])
      await expect(storage.repositories.stockMovements.list()).resolves.toEqual([receipt, saleMovement])
      await expect(storage.repositories.sales.list()).resolves.toEqual([sale])
      await expect(storage.repositories.cashSessions.list()).resolves.toEqual([session])
      await expect(storage.repositories.cashExpenses.list()).resolves.toEqual([expense])
      await expect(storage.repositories.settings.list()).resolves.toEqual([setting])
      await expect(storage.repositories.suppliers.list()).resolves.toEqual([supplier])
      await expect(storage.repositories.purchases.get(purchase.id)).resolves.toEqual(purchase)
      await expect(storage.repositories.supplierPayments.list()).resolves.toEqual([payment])
      await expect(storage.repositories.presentations.list()).resolves.toEqual([presentation])
      await expect(storage.repositories.combos.get(combo.id)).resolves.toEqual(combo)
      await expect(storage.repositories.productImages.list()).resolves.toEqual([image])

      const updatedCombo = { ...combo, components: [{ productId: product.id, quantity: 2 }] }
      const updatedPurchase = { ...purchase, lines: [{ ...purchase.lines[0]!, quantity: 4 }] }
      await storage.repositories.combos.put(updatedCombo)
      await storage.repositories.purchases.put(updatedPurchase)
      await expect(storage.repositories.combos.get(combo.id)).resolves.toEqual(updatedCombo)
      await expect(storage.repositories.purchases.get(purchase.id)).resolves.toEqual(updatedPurchase)
    })

    it('revierte todo el trabajo si la transacción falla', async () => {
      const setting = { id: 'rollback-setting', value: 'no debe guardarse' }
      const failure = new Error('fallo de prueba')
      await expect(storage.transaction(async (repos) => {
        await repos.settings.put(setting)
        throw failure
      })).rejects.toBe(failure)
      await expect(storage.repositories.settings.get(setting.id)).resolves.toBeUndefined()
    })

    it('exporta y restaura una instantánea reemplazando el contenido', async () => {
      const before = { id: 'snapshot-setting', value: { retained: true } }
      await storage.repositories.settings.put(before)
      const snapshot = await storage.exportSnapshot()
      await storage.repositories.settings.put({ id: 'later-setting', value: false })
      await storage.restoreSnapshot(snapshot)
      await expect(storage.exportSnapshot()).resolves.toEqual(snapshot)

      const user = { id: 'invalid-snapshot-user', name: 'Dueño', role: 'owner' as const, active: true, passwordHash: 'hash' }
      const session = { id: 'invalid-snapshot-session', sellerId: user.id, openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 0 }
      const duplicateSale = { id: 'invalid-snapshot-sale', cashSessionId: session.id, sellerId: user.id, lines: [], totalCents: 0, payment: { type: 'qr' as const, receiptConfirmed: true as const }, createdAt: '2026-12-10T10:01:00.000Z' }
      await expect(storage.restoreSnapshot({ ...snapshot, users: [user], cashSessions: [session], sales: [duplicateSale, duplicateSale] })).rejects.toThrow()
      await expect(storage.exportSnapshot()).resolves.toEqual(snapshot)
    })

    it('rechaza una venta repetida sin dejar líneas parciales', async () => {
      const user = { id: 'duplicate-seller', name: 'Vendedor', role: 'seller' as const, active: true, passwordHash: 'hash' }
      const session = { id: 'duplicate-session', sellerId: user.id, openedAt: '2026-12-10T10:00:00.000Z', openingFloatCents: 0 }
      const sale = { id: 'duplicate-sale', cashSessionId: session.id, sellerId: user.id, lines: [], totalCents: 0, payment: { type: 'qr' as const, receiptConfirmed: true as const }, createdAt: '2026-12-10T10:01:00.000Z' }
      await storage.repositories.users.put(user)
      await storage.repositories.cashSessions.put(session)
      await storage.repositories.sales.add(sale)

      await expect(storage.repositories.sales.add({ ...sale, lines: [{
        type: 'combo', comboId: 'missing-combo', quantity: 1, unitPriceCents: 1,
        components: [], stockMovementIds: [],
      }] })).rejects.toThrow()
      await expect(storage.repositories.sales.list()).resolves.toEqual([sale])
    })
  })
}
