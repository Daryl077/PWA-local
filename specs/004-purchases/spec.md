# Feature Specification: Compras, Proveedores y Compras a Crédito

**Feature Branch**: `feat/agent-7-purchases` (`T-023`) | **Created**: 2026-11-30

## Alcance
- Exclusivo del Dueño (`auth.can('manage_purchases')`).
- **Directorio de proveedores (`RF-COM-01`)**: alta, edición y activación/desactivación con nombre, teléfono/WhatsApp, canal de pedido y notas.
- **Ingreso verificado de mercadería (`RF-COM-03`)**: registrar compra vinculada a un proveedor con líneas (`productId`, `quantity`, `expiryDate`, `unitCostCents`, `acceptExpired?`). Cada línea llama a `InventoryService.receiveLot` para crear el lote y su `StockMovement` de ingreso, guardando el `lotId` resultante en `PurchaseLine`.
- **Compras a crédito (`RF-COM-07`, `R-11`)**:
  - Condición `cash` (contado: `paidCents = totalCents`) o `credit` (crédito: exige `dueDate`, permite `initialPaidCents >= 0`).
  - Registro de abonos en `supplierPayments` (append-only) validando que no exceda el saldo pendiente (`totalCents - paidCents`).
  - Indicadores claros de compras pendientes, próximas a vencer y vencidas por proveedor.
