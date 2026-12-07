import type { Id, IsoDateTime } from '../../contracts/common'
import type { AuthService, InventoryService, PurchasesService } from '../../contracts/services'
import type { Storage } from '../../contracts/storage'
import { createInventoryFake } from '../inventory'
import { PurchasesServiceImpl } from './domain/purchases-service'
import { MemoryStorage } from './testing/memory-storage'

function createPermissiveAuth(): AuthService {
  const user = { id: 'fake-owner-id', name: 'Dueño Fake', role: 'owner' as const, active: true }
  return {
    currentUser: () => user,
    login: async () => ({ ok: true, value: user }),
    logout: () => {},
    lock: () => {},
    can: () => true,
    createSeller: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    setSellerActive: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    resetSellerPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    changeOwnPassword: async () => ({ ok: false, error: { code: '', what: '', why: '', how: '' } }),
    listSellers: async () => [],
  }
}

export type PurchasesFakeOptions = {
  storage?: Storage
  auth?: AuthService
  inventory?: InventoryService
  now?: () => IsoDateTime
  newId?: () => Id
}

/**
 * Versión en memoria de PurchasesService para pruebas de otros módulos (RF-COM-01, RF-COM-03, RF-COM-07).
 */
export function createPurchasesFake(options: PurchasesFakeOptions = {}): PurchasesService {
  const storage = options.storage ?? new MemoryStorage()
  const auth = options.auth ?? createPermissiveAuth()
  const inventory =
    options.inventory ??
    createInventoryFake({
      now: options.now,
      newId: options.newId,
    })

  return new PurchasesServiceImpl(storage, auth, inventory, {
    now: options.now,
    newId: options.newId,
  })
}
