// Puerta pública del módulo de compras, proveedores y créditos (T-023).
// Otros módulos solo pueden importar por aquí o por src/contracts/.

export {
  analyzeCreditPurchases,
  daysBetween,
  getCreditStatus,
  type CreditAlertStatus,
  type CreditAlertsSummary,
  type CreditPurchaseSummary,
} from './domain/credit-alerts'
export {
  PurchasesServiceImpl,
  type PurchasesServiceOptions,
} from './domain/purchases-service'
export { createPurchasesFake, type PurchasesFakeOptions } from './fake'
export { formatBs, parseBsToCents } from './ui/format'
export {
  PurchasesScreen,
  type PurchasesScreenProps,
} from './ui/PurchasesScreen'
