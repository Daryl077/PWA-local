# Tasks: Caja y Ventas (POS)

## Carril 2 — Caja (`T-018`, rama `feat/agent-2-cash`, ruta exclusiva `src/features/cash/**`)
- [ ] CASH-01 Escribir pruebas de dominio/servicio de `CashServiceImpl` (apertura única, gastos, `getSessionSummary`, cierre exacto, cierre con diferencia sin explicación rechazado, permiso `open_own_cash`).
- [ ] CASH-02 Implementar `CashServiceImpl` sobre `Storage` y `AuthService` con validación Zod y crear `src/features/cash/fake.ts`.
- [ ] CASH-03 Reemplazar `src/features/cash/ui/cash-screen.tsx` (eliminar `SAMPLE_SALES`, `cardCents` e insignia Prototipo) y añadir pruebas de UI para estado cerrado, abierto con gastos y cierre con arqueo. Exportar todo en `src/features/cash/index.ts`.

## Carril 3 — Punto de Venta (`T-019`, rama `feat/agent-3-sales`, ruta exclusiva `src/features/sales/**`)
- [ ] SALES-01 Escribir pruebas de `SalesServiceImpl` usando `createInventoryFake` y fake de `CashService` (caso PEPS 2 lotes de `REGLAS.md`, lote vencido excluido, stock insuficiente, sin caja abierta, idempotencia por `sale.id`, rollback en `storage.transaction`, vuelto insuficiente).
- [ ] SALES-02 Implementar `SalesServiceImpl` (`registerSale` y `listSales`) y `src/features/sales/fake.ts`.
- [ ] SALES-03 Reemplazar `src/features/sales/ui/sales-screen.tsx` (sin catálogo fijo, sin Tarjeta, sin insignia Prototipo; favoritos + buscador + 2 columnas en tablet + aviso a `#/caja` si no hay caja abierta) + pruebas UI. Exportar todo en `src/features/sales/index.ts`.
