// Puerta pública del módulo de caja (RF-CAJ-01, RF-CAJ-02, RF-CAJ-03, R-08).
// Otros módulos solo pueden entrar por aquí o por src/contracts/.

export { CashServiceImpl, type CashServiceOptions } from './domain/cash-service'
export { createCashFake } from './fake'
export { CashScreen, type CashScreenProps } from './ui/cash-screen'
export type { CashSessionSummary } from '../../contracts/services'
