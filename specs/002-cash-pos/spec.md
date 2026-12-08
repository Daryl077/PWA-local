# Feature Specification: Caja por Turno y Punto de Venta (POS)

**Feature Branches**: `feat/agent-2-cash` (`T-018`) y `feat/agent-3-sales` (`T-019`) | **Created**: 2026-11-30

## Alcance
- **Caja (`src/features/cash/`)**:
  - Apertura de turno único por vendedor con fondo inicial en centavos (`RF-CAJ-01`).
  - Registro de gastos pequeños pagados desde caja (`RF-CAJ-03`).
  - Resumen real en vivo del turno (`getSessionSummary`: fondo, ventas efectivo, ventas QR, gastos, efectivo esperado).
  - Arqueo de cierre (`closeSession`): compara `countedCents` vs `expectedCents` y exige `explanation` cuando `differenceCents !== 0` (`RF-CAJ-02`, `R-08`).
  - Reemplazar prototipo `cash-screen.tsx` quitando `SAMPLE_SALES`, `cardCents` e insignia "Prototipo".
- **Ventas / POS (`src/features/sales/`)**:
  - Bloqueo de venta si el vendedor no tiene caja abierta (`R-08`), mostrando aviso y enlace directo a `#/caja`.
  - Búsqueda rápida + botones de favoritos + stock real por producto (`RF-POS-02`).
  - Asignación de lotes vía `InventoryService.allocateForSale` (PEPS, excluye vencidos, rechazo total si falta stock — `R-01`, `R-02`, `R-04`).
  - Persistencia atómica de `Sale` + todos los `StockMovement` (`type: 'sale'`) en una única `storage.transaction`, con idempotencia por `sale.id`.
  - Cobro exclusivo en efectivo (`receivedCents >= totalCents`, cálculo de vuelto `R-05`) o QR con confirmación manual de comprobante (`RF-POS-04`). Sin método Tarjeta.
  - Diseño móvil primero (botones >= 44 px) y 2 columnas (productos + ticket) en tablet/desktop (`md:`).
