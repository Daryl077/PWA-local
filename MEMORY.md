# MEMORY.md

## Estado actual
- Rama integradora: `plan/correccion-total` (C1–C4 integradas en I4).
- F0 quitó clientes, crédito en ventas y cuentas por cobrar; el crédito con proveedores (`RF-COM-07`) continúa.
- A1–A5 e I1 están integradas: la app usa SQLite WASM en un Web Worker y `SqliteStorage`; A2/A3/A4 corresponden a driver/esquema, repositorios/transacciones y respaldo.
- Migraciones SQLite publicadas: v1 esquema completo; v2 triggers de inmutabilidad; v3 `normal_unit_price_cents` en componentes de combo; v4 columnas de compra por paquete en `purchase_lines` (`user_version` 4). Nunca editar migraciones publicadas.
- Presentaciones y combos descuentan unidades por PEPS en una transacción; las imágenes son JPEG y se exponen como base64 sin prefijo. Las ventas conservan el precio vigente y sus movimientos.
- C1–C4 integradas: edición de lotes (`editLot`, `RF-INV-10`), ingreso de lotes ligado al producto consultado (C2), edición/eliminación de combos (`deleteCombo`, `RF-POS-07`) y compras por paquete (`RF-COM-08`).
- Suite completa más reciente: 648/648 en 66 archivos, 261,76 s (con `sales-screen.test.tsx` estabilizada). Lint, typecheck y build pasaron. El build avisa que el chunk principal mide 629,33 kB.
- P6-23/P6-24 completadas. Pendientes: prueba manual I3 en navegador y celular (nadie ha visto la app funcionando), simulacro de restauración (P7-06), push de `plan/correccion-total`, publicación en Pages y PR a `main`; RNF-PLA-01 y RNF-PLA-05 permanecen 🟡 hasta confirmación.

## Decisiones y reglas útiles
- Datos locales sin backend; Vite publica bajo `/PWA-local/`. No se migran datos de instalaciones Dexie antiguas.
- Contratos entre módulos están en `src/contracts/` y `docs/CONTRATOS.md`; SQL y driver solo en `src/storage/`.
- SQLite usa `PRAGMA user_version`. Cada cambio de esquema es una migración nueva y versionada.
- Dentro de `Storage.transaction`, usar únicamente los repositorios recibidos por el callback; no usar `storage.repositories` ni abrir transacciones anidadas.
- Operaciones multi-tabla (venta, compra, cierre, respaldo) usan una transacción; si falla, no queda escritura parcial.
- Tablas append-only y ventas tienen triggers de inmutabilidad; `restoreSnapshot` los quita y repone dentro de su transacción.
- En venta por presentación, descontar unidades individuales por PEPS. Combo: comprobar stock de todos sus componentes y repartir precio con centavos enteros por residuo mayor; empate respeta el orden guardado.
- Producto imagen: contrato `dataBase64`, solo MIME `image/jpeg`; el driver convierte a/desde BLOB.
- Cobros admitidos: efectivo y QR con confirmación manual; no hay API bancaria.
- Combos: precio > 0 al crear/editar; `deleteCombo` rechaza si ya se vendió (`COMBO_ALREADY_SOLD`). `ProductPresentations` permite editar pero no eliminar.
- C1 limitación conocida: editar un lote no guarda registro de auditoría y altera las ganancias históricas mostradas para ventas previas por caja y combo de ese lote.
- Roles se verifican en servicios/casos de uso; solo Dueño ve costos y márgenes.
- Finanzas se almacenan como centavos enteros. Funciones de dominio reciben `today`; evitar reloj interno.

## Versiones fijadas
- Node `>=22.12.0`; React `19.3.1`; TypeScript `6.0.3`; Vite `8.3.5`; Tailwind `4.3.3`.
- SQLite WASM `3.54.1-build1`; Zod `4.6.7`; vite-plugin-pwa `2.0.0`; Vitest `5.0.5`.

## Revisar antes de entrega
- Prueba manual I3 en navegador y celular (Android/iPhone sin conexión, persistencia tras cerrar/reabrir y simulacro de restauración en dispositivo vacío).
- Verificar seguridad/permisos, redondeo de combos y compras por paquete, migración v4, referencias SQL diferidas y restauración de tablas inmutables.
- No afirmar RNF-PLA-01 ni RNF-PLA-05 como ✅ hasta la confirmación de pruebas manuales.
