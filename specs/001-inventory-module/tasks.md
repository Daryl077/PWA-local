# Tasks: Inventory Module

## Completado (integrado)
- [x] T001-T003 Estructura base `src/features/inventory/` (`domain/`, `ui/`, `index.ts`, `fake.ts`, `contracts.test.ts`, `public-api.test.ts`).
- [x] T004-T006 Contratos (`src/contracts/entities.ts`, `src/contracts/services.ts`, `register_waste` en `permissions.ts`), `StorageImpl` y esquemas Zod (`src/features/inventory/domain/schemas.ts`).
- [x] T008-T010 Dominio y servicio de catálogo (`category.ts`, `product.ts`, `inventory-catalog-service.ts` + pruebas co-ubicadas).
- [x] T011a `CategoryList.tsx`, `CategoryForm.tsx`, `CategoryScreen.tsx` + `CategoryScreen.test.tsx`.
- [x] T015-T020 Dominio de lotes/movimientos (`lot.ts`, `stock-movement.ts`, `stock-logic.ts`) y `LotInventoryServiceImpl` (`inventory-service.ts`) + pruebas co-ubicadas.
- [x] T021 `LotForm.tsx`, `LotList.tsx`, `LotScreen.tsx` + pruebas co-ubicadas.

## Pendiente — Carril 1 (`T-017`, rama `feat/agent-1-inventory`, ruta exclusiva `src/features/inventory/**`)
- [ ] T022 Unificar `InventoryServiceImpl` completo (catálogo + lotes + `listLots` + `listMovements`) en `src/features/inventory/domain/` y exportarlo desde `src/features/inventory/index.ts`.
- [ ] T023 [US1] Crear `ProductList.tsx`, `ProductForm.tsx`, `ProductScreen.tsx` y sus pruebas co-ubicadas (Dueño CRUD completo; Vendedor solo lectura ocultando `costCents` con `auth.can('view_costs')`).
- [ ] T024 [US3] Crear `ExpirationAlerts.tsx` y `ExpirationAlerts.test.tsx` (solo visible para Dueño `view_costs`; lista vencidos y próximos a vencer con pérdida potencial).
- [ ] T025 [US1/US2/US3] Crear `InventoryScreen.tsx` + `InventoryScreen.test.tsx` con pestañas internas (Productos, Lotes, Categorías, Alertas) filtradas por permisos (`view_stock`, `manage_products`, `manage_categories`, `view_costs`), cargando productos y lotes reales desde `InventoryService` (`listProducts`, `listLots`). Exportar en `src/features/inventory/index.ts`.
- [ ] T026 Verificar `npm run lint && npm run typecheck && npx vitest run src/features/inventory && npm run build`.
