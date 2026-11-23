// Puerta pública del módulo de inventario (INV-003).
// Otros módulos solo pueden entrar por aquí o por src/contracts/.
// `domain/` y `ui/` son internos hasta que una tarea agregue algo público.

export { createInventoryFake } from './fake'
export { LotInventoryServiceImpl } from './domain/inventory-service'
export { LotScreen, type LotScreenProps } from './ui/LotScreen'
export type { ExpiringLot, InventoryService, LotAllocation } from '../../contracts/services'
