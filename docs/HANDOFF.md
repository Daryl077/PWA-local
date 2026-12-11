# HANDOFF — se sobrescribe en cada checkpoint

- Actualizado: 2026-12-11 (America/La_Paz)
- Rama: `plan/correccion-total`
- Estado: integración I4 de C1, C2, C3 y C4 terminada. Pendientes: push, publicación en Pages, prueba manual I3 y PR a `main`.
- Este checkpoint incluye las uniones de `feat/lotes-compras` y `feat/combos-cuenta`, la estabilización de `sales-screen.test.tsx` y `Plan-Task: I4`.

## Hecho

- F0 quitó clientes, el pago de venta a crédito y cuentas por cobrar. Se mantiene el crédito con proveedores (`RF-COM-07`).
- A1–A5 reemplazaron Dexie por SQLite WASM en un Web Worker con `opfs-sahpool`; la app usa `SqliteStorage`. No hay migración de datos antiguos.
- El esquema SQLite está en `user_version` 4: v1 esquema completo; v2 triggers de inmutabilidad; v3 columna `normal_unit_price_cents` para el precio normal de componentes de combo; v4 columnas de compra por paquete (`line_total_cents`, `presentation_id`, `presentation_name`, `package_quantity`, `units_per_presentation`) en `purchase_lines`.
- I1 integró ambas ramas. Se resolvió el único conflicto en `sales-service.ts`, conservando presentaciones/combos y usando en las transacciones los repositorios recibidos, incluida la sesión de caja.
- Las pruebas de integración SQLite cubren PEPS de presentación entre dos lotes, combo, caja, ganancias y respaldo con imagen/presentación/combo/líneas de venta.
- P6-23 y P6-24 quedan marcadas completas en `docs/PLAN-CORRECCION.md`.
- **C1 (`RF-INV-10`)**: `InventoryService.editLot` corrige costo unitario y vencimiento en una transacción (sin cambiar producto ni cantidad); si proviene de una compra, ajusta la línea y el total y advierte antes si hubo ventas del lote en presentaciones o combos (`getLotPresentationComboSoldUnits`).
- **C2**: `LotScreen` liga el ingreso de lotes al producto consultado sin doble selección de producto.
- **C3 (`RF-POS-07`)**: edición de combos (precio `> 0`, componentes y estado activo conservando copia histórica en ventas) y eliminación (`deleteCombo`) solo si nunca se vendió (`COMBO_ALREADY_SOLD`), con diálogo de confirmación en `ComboScreen`.
- **C4 (`RF-COM-08`)**: compra por unidad o presentación activa en `PurchasesService` y `PurchaseModal`, guardando `lineTotalCents` exacto y redondeando `unitCostCents` al centavo más cercano.

## Verificación

- `npm run lint`: verde; `npm run typecheck`: verde; `npm run build`: verde.
- `npm run test`: 648/648, 66 archivos; 261,76 s (se estabilizó con `waitFor` la prueba inestable de `IntersectionObserver` en `sales-screen.test.tsx`, verificada 5/5 corridas seguidas).
- El build conserva el aviso de chunk principal de 629,33 kB.
- `R-15`, `R-16` y `R-17` verificadas una sola vez y en orden en `docs/REGLAS.md`; `migrations.ts` en `user_version` 4.
- La prueba manual I3 en navegador y celular no se ha hecho (nadie ha visto la app funcionando); RNF-PLA-01 y RNF-PLA-05 siguen 🟡.

## Para revisión humana

- Contratos y retiro de clientes: `b43a45c` (F0).
- Driver, esquema y migraciones SQLite: `58f12c4` (A2).
- Repositorios y transacciones SQLite: `c812551` (A3).
- Conexión SQLite a la app/PWA: `b10451e` (A5).
- Integración de ramas: `eb5bf05`, `96ab85d`; precio normal de combo/migración v3: `ab8e90f`, `a6b32ab`; integración de venta y respaldo: `b684d06` (I1).
- Contratos y permisos P2: `a95683a`, `caf188d`, `62886dc`, `6d3798e`, `b2602e6`, `53d2401`, `8e8f53e`, `0d1d83c`.
- C1, C2 y C4 (`feat/lotes-compras`, último commit `5cb69a7`), commit de merge `c08a425`.
- C3 (`feat/combos-cuenta`, último commit `1e9206a`), commit de merge `6530fcf`.
- Estabilización de prueba `sales-screen.test.tsx`: `600524e`.
- Limitación conocida de C1 (auditoría): la edición de lotes no guarda registro de auditoría.
- Limitación conocida de C1 (ganancias): las ganancias históricas de ventas por caja (presentación) y combo cambian si se edita el costo de un lote ya vendido.
- Nota: `ProductPresentations` permite editar pero no eliminar.

## Riesgos y pendientes

- Revisar con cuidado los contratos SQL/mapeos de líneas de combo y las transacciones ligadas a sus repositorios, así como la migración v4 y el respaldo con compras por paquete.
- Pendientes: prueba manual **I3** en navegador y celular (nadie ha visto la app funcionando; incluye pruebas Android/iPhone y simulacro de restauración indicados en `docs/RELEASE.md` antes de cerrar P7-06), push de `plan/correccion-total`, publicación en Pages y PR a `main`.

## Siguiente paso exacto

- Subir `plan/correccion-total` a `origin`, publicarla en GitHub Pages, ejecutar la prueba manual I3 en navegador y celular y, si todo sale bien, abrir el PR a `main`.
