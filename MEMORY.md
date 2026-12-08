# MEMORY.md

## Estado actual
- **Plan de corrección:** F1/F2 completadas; P1-07, P3-04, P3-05, P4-01, P4-02, P5-01, P5-03, P5-06 y P6-01/P6-08/P6-09/P6-10/P6-21 hechos; 28 tareas de 31. P1-07 deja compras/abonos idempotentes; P3-04 asigna PEPS y guarda venta/movimientos dentro de una transacción; P3-05 serializa apertura/cierre y venta con caja; P4-01 valida integridad del respaldo y P4-02 prepara copia previa; P5-06 configura la ruta `/PWA-local/` para GitHub Pages. P6-10: VC verde (530/530); P6-21 cerrada por aceptación de cinco Must como limitaciones. Pruebas manuales RNF-PLA-01/05 pendientes para el 13 dic.
- **Base:** Node >=22.12.0; React 19.3.1, TypeScript 6.0.3, Vite 8.3.5, Tailwind 4.3.3, Dexie 4.4.7, Zod 4.6.7, vite-plugin-pwa 2.0.0, Vitest 5.0.5.
- **Storage:** Dexie v3 (`version(1)`/`version(2)` intactas; v2 agrega proveedores/compras y v3 clientes/abonos).
- **Módulos:** auth de referencia; compras/proveedores/crédito listas y atómicas; ventas validan permiso, identidad, producto activo, líneas fusionadas y límite 10.000; inventario redacta costos según `view_costs`. T-017 sigue pendiente.
- **Clientes/crédito (RF-RPT-03):** ventas y abonos validan saldo en transacción; `CustomersServiceImpl` aplica permisos y 15 días por defecto; `ReportsServiceImpl` agrupa saldos por días desde vencimiento, con pagos FIFO.
- **Integrador:** daryl, rama `plan/correccion-total`.

## Decisiones tomadas
- PWA local sin backend ni React Router; rutas nativas por hash en `src/app/routes.tsx`.
- Contratos en `src/contracts/` y `docs/CONTRATOS.md`; Dexie solo en `src/storage/`.
- Compras ingresan lotes y movimientos dentro de la transacción de compra mediante `receiveLotIntoTx`; no abren transacciones anidadas.
- `listProducts`, `listLots` y `listExpiringLots` obtienen la visibilidad del costo desde `AuthService.can('view_costs')`; las vistas usan `null` para ocultarlo.
- RF-SEG-06: `AuthService` restringe restablecimiento de contraseña al Dueño, permite cambio propio con verificación y hash PBKDF2; la acción `change_own_password` aplica a ambos roles.
- RF-SEG-07: bloqueo automático predeterminado a 5 minutos, ajustable por el Dueño (0 desactiva); el ticket permanece montado en un contenedor oculto e inerte.
- RF-PLA-02: `src/shared/money.ts` centraliza formato y parseo de centavos; importes agrupados ambiguos se rechazan y el parseo limita montos a Bs 1.000.000.000.
- P5-03 eliminó `cash-summary` obsoleto y las pantallas/semillas de prototipo; no quedaban `it.todo` ejecutables.
- P6-01 adoptó como supuestos A-1 (R-12 crédito a clientes) y A-12 (R-13 restauración conserva la contraseña del Dueño); RF-SEG-06/07 son los requisitos nuevos ya implementados.
- Ventas a crédito de clientes (RF-RPT-03): P6-08 a P6-10 están implementadas; POS muestra crédito disponible, Clientes registra abonos y Reportes agrupa saldos por antigüedad, con pantallas restringidas por rol.
- Cobros admitidos: efectivo y QR con confirmación manual; no hay integración bancaria.
- P3-04: para rollback de resultados de negocio dentro de Dexie, `registerSale` lanza un error interno tipado y lo convierte de nuevo en `Result` fuera de la transacción; una respuesta `{ ok: false }` simple no aborta Dexie.
- P3-05: `closeSession` calcula el resumen desde los mismos repositorios transaccionales que guardan el cierre; el texto de explicación se trimmea antes de validar y persistir.
- P4-01: mantener el formato de exportación v2 y migración explícita v1→v2; límites y referencias se validan al importar antes de `restoreSnapshot`.
- P4-02: validar y mostrar fecha/conteos del archivo antes de importar; exportar la copia previa y pedir confirmación explícita antes del reemplazo. Usar el diálogo accesible compartido también para eliminar productos.
- P5-06: publicar en GitHub Pages del repositorio `Daryl077/PWA-local`, bajo `/PWA-local/`; mantener `id`, `start_url`, `scope` e íconos del manifest relativos para que resuelvan bajo ese subdirectorio.
- El saldo de crédito se calcula con ventas de tipo `credit` menos todos los abonos registrados del cliente; la lista del POS solo incluye clientes activos y no expone teléfono ni límite total.

## Errores a evitar
- Nunca editar `version(1)` ni `version(2)` de Dexie; nuevas tablas requieren versión y migración.
- No importar archivos internos de otros módulos; usar `index.ts` o `src/contracts/`.
- En `storage.test.ts`, importar `fake-indexeddb/auto` antes de Dexie y cerrar la BD en `afterEach`.
- En `app.test.tsx`, las alertas tras un login/desbloqueo PBKDF2 fallido esperan hasta 10 s; el timeout predeterminado de Testing Library puede vencer bajo la carga de la suite.
- Mantener `.kilo/**` y `.worktrees/**` ignorados en ESLint y Vitest.
- Preservar encabezados fijos de `AGENTS.md`, `MEMORY.md`, `docs/CONTRATOS.md` y formato `**T-009 …**` exigidos por `scripts/context-pack.test.mjs`.
