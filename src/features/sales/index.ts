export { createCustomersFake, createSalesFake } from './fake'
export type { CustomersFakeOptions, SalesFakeOptions } from './fake'
export { formatCents, parseBsToCents } from './domain/money'
export { SalesServiceImpl, resolvePayment } from './domain/sales-service'
export { CustomersServiceImpl } from './domain/customers-service'
export type { CustomersServiceOptions } from './domain/customers-service'
export type {
  SalesServiceCash,
  SalesServiceInventory,
  SalesServiceOptions,
} from './domain/sales-service'
export { SalesScreen } from './ui/sales-screen'
export type { SalesScreenProps } from './ui/sales-screen'
export { CustomersScreen } from './ui/customers-screen'
