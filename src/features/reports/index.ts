// Puerta pública del módulo de reportes (T-022).
// Otros módulos solo pueden entrar por aquí o por src/contracts/.
// `domain/` y `ui/` son internos hasta que una tarea agregue algo público.

export { ReportsServiceImpl } from './domain/reports-service'
export type { ReportsDeps } from './domain/reports-service'
export { createReportsFake } from './fake'
export { ReportsScreen, type ReportsScreenProps } from './ui/ReportsScreen'
export type {
  DailyShiftReport,
  ExpiringLot,
  ProductProfitReport,
  WasteAndExpiryReport,
  WasteReportEntry,
} from '../../contracts/services'
