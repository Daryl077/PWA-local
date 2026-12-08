# Feature Specification: Inventory Module

**Feature Branch**: `001-inventory-module` | **Updated**: 2026-11-30 | **Status**: En progreso (`T-017`)

## Alcance
- Catálogo de productos (`Product` sin campo `description`: `id`, `name`, `categoryId`, `priceCents`, `costCents`, `minStock`, `isFavorite`, `active`).
- Categorías con nombre y días de alerta previa al vencimiento (`expiryAlertDays`).
- Ingreso de mercadería por lote (`Lot`), con cantidad, fecha de vencimiento (`YYYY-MM-DD`) y costo unitario (`unitCostCents`).
- Stock calculado a partir de movimientos inmutables (`StockMovement`) en almacenamiento append-only.
- Rotación PEPS (`allocateForSale`): descuenta primero del lote no vencido con vencimiento más próximo; rechaza completo (`INSUFFICIENT_STOCK`) si no alcanza.
- Alertas de vencimiento (`listExpiringLots`) según `expiryAlertDays` de cada categoría; oculta `unitCostCents` (`null`) y la UI de alertas al Vendedor.
- Registro de mermas (`registerWaste`) y ajustes (`adjustStock`) exclusivos del Dueño.

## User Scenarios & Testing

### US1 — Gestión de categorías y productos (P1)
1. Dueño crea, edita y elimina categorías sin productos asociados (`CategoryScreen`, ya implementado).
2. Dueño crea, edita, activa/desactiva y marca favoritos en productos (`ProductForm`, `ProductList`, `ProductScreen`, pendiente en `T-017`).
3. Vendedor consulta el catálogo de productos sin ver `costCents` (`auth.can('view_costs') === false`).

### US2 — Registro y gestión de stock por lotes (P1)
1. Dueño registra ingresos (`receiveLot`), mermas (`registerWaste`) y ajustes (`adjustStock`); Vendedor solo consulta (`LotScreen`, ya implementado contra servicio; falta migrar rutas de `demo-seed` a `StorageImpl`).
2. `InventoryServiceImpl` unifica catálogo (`InventoryServiceImpl`) y lotes (`LotInventoryServiceImpl`) más `listLots` y `listMovements`.

### US3 — Alertas de vencimiento (P2)
1. `ExpirationAlerts.tsx` visible solo para Dueño (`auth.can('view_costs')`), muestra lotes vencidos y próximos a vencer con pérdida potencial.
2. `InventoryScreen.tsx` integra pestañas internas (Productos, Lotes, Categorías, Alertas) filtradas por permisos (`view_stock`, `manage_products`, `manage_categories`, `view_costs`).

## Requirements
- **RF-INV-01**: Catálogo centralizado de productos con precio, costo, categoría y stock mínimo.
- **RF-INV-02 / RF-INV-03 / RF-INV-06**: Existencias en tiempo real por lote, fecha de vencimiento y rotación PEPS.
- **RF-INV-04**: Alertas de próximos a vencer con umbral configurable por categoría.
- **RF-INV-05**: Registro de mermas y baja de vencidos con motivo y pérdida (`quantity * lot.unitCostCents`).
- **RF-SEG-02 / RF-SEG-04**: Vendedor solo consulta existencias y precios de venta sin ver costos ni alertas financieras.
