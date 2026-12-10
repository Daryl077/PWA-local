// Puerta pública del módulo de inventario (INV-003).
// Otros módulos solo pueden entrar por aquí o por src/contracts/.
// `domain/` y `ui/` son internos hasta que una tarea agregue algo público.

export { createInventoryFake } from './fake'
export {
  InventoryServiceImpl,
  LotInventoryServiceImpl,
  type ReceiveLotInput,
} from './domain/inventory-service'
export { receiveLotIntoTx } from './domain/inventory-service'
export { CategoryScreen } from './ui/CategoryScreen'
export { ComboScreen } from './ui/ComboScreen'
export { ExpirationAlerts } from './ui/ExpirationAlerts'
export { InventoryScreen } from './ui/InventoryScreen'
export { LotScreen, type LotScreenProps } from './ui/LotScreen'
export { ProductForm } from './ui/ProductForm'
export { ProductList } from './ui/ProductList'
export { ProductScreen } from './ui/ProductScreen'
export type { ExpiringLot, InventoryService, LotAllocation } from '../../contracts/services'
