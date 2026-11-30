# MEMORY.md

## Estado actual
- **Base lista (Ola 0 / T-016)**: `lint`, `typecheck`, `build` y `test` (30 archivos, 296 pruebas) en verde.
- **Storage**: `src/storage/storage.ts` con Dexie v2 (`version(1)` intacta + `version(2)` para `suppliers`, `purchases`, `supplierPayments`).
- **Módulos listos o parciales**:
  - `auth` (referencia estructural): dominio, PBKDF2, login, bloqueo rápido y guardias completos; falta UI vendedores (`T-020`).
  - `inventory`: dominio catálogo/lotes/PEPS, `CategoryScreen` y `LotScreen` completos; falta servicio unificado, CRUD productos, alertas y vista integrada (`T-017`).
  - `system`: `SystemStatus` probado; falta exportar e integrar en `#/respaldo` (`T-021`).
  - `cash` y `sales`: solo prototipos UI sin servicios reales (`T-018`, `T-019`).
  - `backup`, `reports`, `purchases`: pendientes (`T-021`, `T-022`, `T-023`).
- **Versiones clave (`package.json`)**: Node >=22.12.0, React 19.3.1, TypeScript 6.0.3, Vite 8.3.5, Tailwind 4.3.3, Dexie 4.4.7, Zod 4.6.7, vite-plugin-pwa 2.0.0, Vitest 5.0.5, ESLint 10.13.0.
- **Integrador**: daryl.

## Decisiones tomadas
- PWA 100% local sin backend ni React Router; enrutado nativo por hash en `src/app/routes.tsx`.
- Contratos cerrados en `src/contracts/` y `docs/CONTRATOS.md` (incluye `listLots`, `listMovements`, `listExpenses`, `getSessionSummary`, `listSales`, `PurchasesService`, `ReportsService`).
- Compras a crédito a proveedores (`RF-COM-07`) incluidas en Dexie v2; ventas a crédito a clientes (`RF-RPT-03`) diferidas a Fase 8.
- Cobros permitidos únicamente en `cash` (efectivo) y `qr` (confirmación manual); sin tarjeta.
- Trabajo paralelo en 7 `git worktree` (`.worktrees/agent-1`..`7`) con propiedad disjunta y relevo por `.handoff.md`.

## Errores a evitar
- Nunca editar `version(1)` en `src/storage/storage.ts` ni importar archivos internos entre módulos.
- Mantener `.kilo/**` y `.worktrees/**` ignorados en `eslint.config.js` y `vite.config.ts`.
- En ramas de tarea no editar `MEMORY.md`, `docs/TAREAS.md`, `src/contracts/` ni `src/storage/storage.ts`.
- En `storage.test.ts`, importar `fake-indexeddb/auto` antes que `dexie` y cerrar la BD en `afterEach`.
- Preservar encabezados `## Stack y estructura` (`AGENTS.md`), `## Estado actual` (`MEMORY.md`), `## Tipos base` (`docs/CONTRATOS.md`) y formato `**T-009 ...**` (`docs/TAREAS.md`) exigidos por `scripts/context-pack.test.mjs`.
