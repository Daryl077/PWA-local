import { describe, expect, it } from 'vitest'

import type { Action, AuthService } from '../../../contracts/services'
import { MemoryStorage } from '../testing/memory-storage'
import { InventoryServiceImpl } from './inventory-service'

function createAuth(actions: Action[]): AuthService {
  const user = { id: 'user-1', name: 'Usuario', role: actions.includes('manage_products') ? 'owner' as const : 'seller' as const, active: true }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {}, lock: () => {}, can: (action) => actions.includes(action),
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

describe('product image InventoryService (RF-INV-09)', () => {
  it('lets the Owner save, read and remove a product image', async () => {
    const storage = new MemoryStorage()
    await storage.products.put({
      id: 'product-1', name: 'Ron', categoryId: 'category-1', priceCents: 8000,
      costCents: 6000, minStock: 0, isFavorite: false, active: true,
    })
    const service = new InventoryServiceImpl(storage, createAuth(['manage_products']), {
      now: () => '2026-12-10T12:00:00.000Z',
    })

    const saved = await service.saveProductImage({ productId: 'product-1', dataBase64: 'QUJD' })
    expect(saved).toMatchObject({ ok: true, value: {
      id: 'product-1', productId: 'product-1', mimeType: 'image/jpeg',
      dataBase64: 'QUJD', createdAt: '2026-12-10T12:00:00.000Z',
    } })
    await expect(service.getProductImage('product-1')).resolves.toEqual(saved.ok ? saved.value : null)
    await expect(service.removeProductImage('product-1')).resolves.toMatchObject({ ok: true })
    await expect(service.getProductImage('product-1')).resolves.toBeNull()
  })

  it('lets a Seller view an image but denies changing or removing it', async () => {
    const storage = new MemoryStorage()
    await storage.products.put({
      id: 'product-1', name: 'Ron', categoryId: 'category-1', priceCents: 8000,
      costCents: 6000, minStock: 0, isFavorite: false, active: true,
    })
    const originalImage = {
      id: 'product-1', productId: 'product-1', mimeType: 'image/jpeg' as const,
      dataBase64: 'QUJD', createdAt: '2026-12-09T12:00:00.000Z',
    }
    await storage.productImages.put(originalImage)
    const service = new InventoryServiceImpl(storage, createAuth(['view_stock']))

    await expect(service.getProductImage('product-1')).resolves.toEqual(originalImage)
    await expect(service.saveProductImage({ productId: 'product-1', dataBase64: 'REVG' }))
      .resolves.toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await expect(service.removeProductImage('product-1'))
      .resolves.toMatchObject({ ok: false, error: { code: 'NOT_AUTHORIZED' } })
    await expect(storage.productImages.get('product-1')).resolves.toEqual(originalImage)
  })
})
