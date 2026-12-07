# MEMORY.md

## Estado actual
- **Plan de corrección:** F1 y compuerta F2 completadas; P5-01, P5-03 y P6-01 hechos; 18 tareas de 31. VC actual: 502 pruebas, lint, typecheck y build verdes.
- **Base:** lint, typecheck, suite completa y build pasan. Node >=22.12.0; React 19.3.1, TypeScript 6.0.3, Vite 8.3.5, Tailwind 4.3.3, Dexie 4.4.7, Zod 4.6.7, vite-plugin-pwa 2.0.0, Vitest 5.0.5.
- **Storage:** Dexie v2 (`version(1)` intacta; v2 agrega `suppliers`, `purchases`, `supplierPayments`).
- **Módulos:** auth de referencia; compras/proveedores/crédito listas y atómicas; ventas validan permiso, identidad, producto activo, líneas fusionadas y límite 10.000; inventario redacta costos según `view_costs`. T-017 sigue pendiente.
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
- Ventas a crédito de clientes (RF-RPT-03) siguen en fase 6; P6-08 a P6-10 se ejecutan según la matriz de trazabilidad.
- Cobros admitidos: efectivo y QR con confirmación manual; no hay integración bancaria.

## Errores a evitar
- Nunca editar `version(1)` ni `version(2)` de Dexie; nuevas tablas requieren versión y migración.
- No importar archivos internos de otros módulos; usar `index.ts` o `src/contracts/`.
- En `storage.test.ts`, importar `fake-indexeddb/auto` antes de Dexie y cerrar la BD en `afterEach`.
- En `app.test.tsx`, las alertas tras un login/desbloqueo PBKDF2 fallido esperan hasta 10 s; el timeout predeterminado de Testing Library puede vencer bajo la carga de la suite.
- Mantener `.kilo/**` y `.worktrees/**` ignorados en ESLint y Vitest.
- Preservar encabezados fijos de `AGENTS.md`, `MEMORY.md`, `docs/CONTRATOS.md` y formato `**T-009 …**` exigidos por `scripts/context-pack.test.mjs`.
