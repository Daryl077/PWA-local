# Feature Specification: Administración del Dueño (Vendedores, Respaldo, Sistema y Reportes)

**Feature Branches**: `feat/agent-4-sellers` (`T-020`), `feat/agent-5-backup` (`T-021`), `feat/agent-6-reports` (`T-022`) | **Created**: 2026-11-30

## Alcance
- **Gestión de Vendedores (`T-020`, `src/features/auth/`)**:
  - `SellersScreen.tsx` protegida con `RouteGuard` (`manage_sellers`).
  - Usa `listSellers`, `createSeller` y `setSellerActive` de `AuthService`. Validación de entradas con Zod.
- **Respaldo y Estado del Sistema (`T-021`, `src/features/backup/` + `src/features/system/index.ts`)**:
  - `BackupServiceImpl`: `exportBackup()` serializa tablas de negocio excluyendo `passwordHash` de `users`; descarga `.json` y ofrece Web Share API (`navigator.share`) cuando está disponible.
  - `importBackup(file)`: valida archivo con Zod y restaura tablas dentro de `storage.transaction` (pidiendo confirmación explícita en UI antes de reemplazar datos). Si el respaldo no trae usuarios o mantiene el `Dueño` local, conserva credenciales locales para no bloquear el acceso.
  - `BackupReminder.tsx`: recordatorio diario (máximo 1 cada 24 h en `settings`) no bloqueante.
  - Exportar `SystemStatus` desde `src/features/system/index.ts` e integrarlo en `BackupScreen.tsx`.
- **Reportes del Dueño (`T-022`, `src/features/reports/`)**:
  - `ReportsServiceImpl` valida `auth.can('view_reports')`.
  - `getDailyShiftSummary(date)` (`RF-RPT-01`): resumen por turno y vendedor (fondo, ventas efectivo/QR, gastos, esperado, contado, diferencia).
  - `getProductProfits(from, to)` (`RF-RPT-02`, `R-07`): unidades vendidas, ingresos, costo real de lotes vendidos (`unitCostCents`), ganancia y porcentaje de margen.
  - `getWasteAndExpiryReport(from, to, today)` (`RF-RPT-04`): mermas del período con pérdida en centavos + lotes vencidos/por vencer.
  - `ReportsScreen.tsx`: selector de fecha/rango y tarjetas móviles accesibles, bloqueado para Vendedor.
