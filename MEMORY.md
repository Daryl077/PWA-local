# MEMORY.md

## Estado actual
- Rama integradora: `plan/correccion-total`.
- F0 quitó clientes, crédito en ventas y cuentas por cobrar; el crédito con proveedores (`RF-COM-07`) continúa.
- A1–A5 e I1 están integradas: la app usa SQLite WASM en un Web Worker y `SqliteStorage`; A2/A3/A4 corresponden a driver/esquema, repositorios/transacciones y respaldo.
- Migraciones SQLite publicadas: v1 esquema completo; v2 triggers de inmutabilidad; v3 agrega `normal_unit_price_cents` a componentes de líneas de combo. Nunca editar migraciones publicadas.
- Presentaciones y combos descuentan unidades por PEPS en una transacción; las imágenes son JPEG y se exponen como base64 sin prefijo. Las ventas conservan el precio vigente y sus movimientos.
- I1 integró y probó caja, presentación, combo, ganancias y respaldo de sus entidades sobre `SqliteStorage` + `MemoryDriver`.
- Suite completa más reciente: 594/594 en 60 archivos, 445,96 s. Lint, typecheck y build pasaron. El build avisa que el chunk principal mide 608,91 kB.
- P6-23/P6-24 completadas. P7-06 sigue pendiente de pruebas manuales en teléfonos y simulacro de restauración; RNF-PLA-01 y RNF-PLA-05 permanecen 🟡 hasta confirmación.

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
- Roles se verifican en servicios/casos de uso; solo Dueño ve costos y márgenes.
- Finanzas se almacenan como centavos enteros. Funciones de dominio reciben `today`; evitar reloj interno.

## Versiones fijadas
- Node `>=22.12.0`; React `19.3.1`; TypeScript `6.0.3`; Vite `8.3.5`; Tailwind `4.3.3`.
- SQLite WASM `3.54.1-build1`; Zod `4.6.7`; vite-plugin-pwa `2.0.0`; Vitest `5.0.5`.

## Revisar antes de entrega
- Prueba Android/iPhone sin conexión, persistencia tras cerrar/reabrir y simulacro de restauración en dispositivo vacío.
- Verificar seguridad/permisos, redondeo de combos, referencias SQL diferidas y restauración de tablas inmutables.
- No afirmar RNF-PLA-01 ni RNF-PLA-05 como ✅ hasta la confirmación de pruebas manuales.
