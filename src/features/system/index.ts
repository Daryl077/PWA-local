// Puerta pública del módulo de sistema (RNF-PLA-06).
// Otros módulos solo pueden entrar por aquí o por src/contracts/.
export { getStorageEstimate, requestPersistentStorage } from './domain/storage'
export type { StorageStatus } from './domain/storage'
export { default as SystemStatus } from './ui/SystemStatus'
