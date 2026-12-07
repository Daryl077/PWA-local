import type { Id, IsoDateTime } from '../../contracts/common'
import type { AuthService, InventoryService } from '../../contracts/services'
import { InventoryServiceImpl } from './domain/inventory-service'
import { MemoryStorage } from './testing/memory-storage'

/** AuthService permisivo para el fake en memoria: el Dueño puede todo. */
function createPermissiveAuth(): AuthService {
  const user = { id: 'fake-user', name: 'Fake', role: 'owner' as const, active: true }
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

/** Fake del contrato completo de inventario para las pruebas de otros módulos. */
export function createInventoryFake(options?: {
  now?: () => IsoDateTime
  newId?: () => Id
}): InventoryService {
  return new InventoryServiceImpl(new MemoryStorage(), createPermissiveAuth(), options)
}
