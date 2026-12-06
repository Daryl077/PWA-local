# Tasks: Administración, Respaldo y Reportes

## Carril 4 — Vendedores UI (`T-020`, rama `feat/agent-4-sellers`, ruta exclusiva `src/features/auth/ui/SellersScreen*` y `src/features/auth/index.ts`)
- [ ] SELLERS-01 Escribir pruebas UI de `SellersScreen` (listar, crear vendedor válido/inválido con Zod, activar/desactivar, bloqueado para Vendedor).
- [ ] SELLERS-02 Implementar `SellersScreen.tsx` sobre `AuthService` y `RouteGuard` (`manage_sellers`) y exportar en `src/features/auth/index.ts`.

## Carril 5 — Respaldo y Sistema (`T-021`, rama `feat/agent-5-backup`, ruta exclusiva `src/features/backup/**` y `src/features/system/index.ts`)
- [ ] BACKUP-01 Exportar `SystemStatus` desde `src/features/system/index.ts` y probar `BackupServiceImpl` (exporta sin `passwordHash`, importa en BD vacía, rechaza JSON corrupto con Zod, conserva acceso local).
- [ ] BACKUP-02 Implementar `BackupServiceImpl` (valida `make_backup`) y `src/features/backup/fake.ts`.
- [ ] BACKUP-03 Implementar `BackupScreen.tsx` (descarga, Web Share API cuando exista, confirmación previa a importar, sección `SystemStatus`) y `BackupReminder.tsx` (recordatorio máx 1 vez cada 24 h en `settings`) + pruebas UI. Exportar en `src/features/backup/index.ts`.

## Carril 6 — Reportes (`T-022`, rama `feat/agent-6-reports`, ruta exclusiva `src/features/reports/**`)
- [ ] RPT-01 Escribir pruebas de `ReportsServiceImpl` (permiso `view_reports`, cálculo exacto de turnos, ganancias/márgenes por costo real de lote `R-07`, mermas y vencimientos).
- [ ] RPT-02 Implementar `ReportsServiceImpl` y `src/features/reports/fake.ts`.
- [ ] RPT-03 Implementar `ReportsScreen.tsx` (selector de fecha/rango y 3 vistas: Turnos, Ganancias, Mermas/Vencimientos) + pruebas UI. Exportar en `src/features/reports/index.ts`.
