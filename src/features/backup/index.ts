// Puerta pública del módulo de respaldo (RNF-PLA-06).
// Otros módulos solo pueden entrar por aquí o por src/contracts/.
// `domain/` y `ui/` son internos hasta que una tarea los haga públicos.
export { BackupServiceImpl } from './domain/backup-service'
export type { BackupService } from '../../contracts/services'
export { createBackupFake } from './fake'
export { BackupScreen, type BackupScreenProps } from './ui/BackupScreen'
export { BackupReminder, type BackupReminderProps } from './ui/BackupReminder'
export type { BackupData } from './domain/backup-schema'
