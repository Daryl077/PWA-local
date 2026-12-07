# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: `plan/correccion-total` · Tarea en curso: P6-08 (clientes y crédito)
- Remoto sincronizado hasta `62fec05` en `origin/plan/correccion-total`.

## Estado
- Fase F2 completa · 18 de 31 tareas `[A]`/`[B]` hechas.
- P6-01 cerrado. P6-08 está en progreso; el contrato C-9 ya tiene commit propio.

## Hecho en este checkpoint
- P6-08: contrato C-9 en `a787616` (`Customer`, pago `credit`, `CustomerPayment` append-only, `CustomersService`, repositorios/snapshot y campos nuevos del resumen de caja).
- El contrato reutiliza permisos existentes: `manage_purchases` para altas/edición y `view_stock` para la vista reducida de cliente del POS.
- Dexie v3 en `3180842`: tablas `customers` y `customerPayments`, repositorios, lista transaccional, exportación/restauración y migración desde v2.
- Storage VR: `npx vitest run src/storage/storage.test.ts` (16/16), incluye preservación de datos v2, tablas nuevas en transacción y round-trip con cliente/abono.
- Los fakes de Cash, Inventory, Purchases, Reports y Sales ya conservan clientes/abonos en repositorios, transacciones y snapshots; pruebas focalizadas de las cinco áreas 314/314 y lint verdes. Commit `0bfcd72`.
- Backup v2 exporta las tablas nuevas y pagos `credit`; al importar v1 agrega clientes y abonos vacíos. La migración compartida también la usa el fake. Suite de Backup 20/20 y lint verdes; commit `62fec05`.
- `npm run typecheck` falla actualmente solo en `sales-service.ts` y `cash-service.ts` por la unión de pago nueva y los campos de resumen todavía pendientes. No se relajaron tipos.
- P6-01 documentó A-1 como R-12 (crédito a clientes) y A-12 como R-13 (restauración y contraseña del Dueño), bajo “Supuestos adoptados (confirmar con el dueño del negocio)”.
- `docs/REQUISITOS-AÑADIDOS.md` confirma que los requisitos nuevos implementados son RF-SEG-06 y RF-SEG-07; RF-RPT-03 es existente y no se modificó en `docs/Requerimientos.md`.
- `docs/TRAZABILIDAD.md` confirma RF-RPT-03 ❌; P6-08 a P6-10 siguen en alcance.
- VR documental: cambios de `docs/REGLAS.md` y `docs/REQUISITOS-AÑADIDOS.md` solo agregan texto; `git diff --check` verde.
- Los commits de P6-01 llevan `Plan-Task: P6-01`.
- P5-03 se revalidó al relevo: grep sin resultados, 30 pruebas focalizadas, lint y typecheck verdes.
- P5-03 eliminó `cash-summary.ts` y su prueba, `demo-seed.ts`, `InventoryRoute.tsx` y `PrototypeScreen.tsx`.
- Se actualizó el test de ventas que aún nombraba Prototipo. `src/app.test.tsx` no tenía expectativas de Prototipo y no había ningún `it.todo` ejecutable pendiente.
- Criterio: `rg -n 'Prototipo|cardCents|demo-seed' src` sin resultados.
- VR: pruebas focalizadas 30/30; suite completa 502/502 en 52 archivos; lint, typecheck, `git diff --check` y build verdes. Build conserva el aviso existente de chunk JS >500 kB.
- Commit: `7ba7812` (`Plan-Task: P5-03`).
- Los registros temporales de prueba del navegador siguen pendientes de limpieza al final: cuenta de Vendedor, categoría y producto inventados (precio Bs 100, costo Bs 40); no hay lote ni venta. No registrar credenciales aquí.

## En progreso
- P6-08 tiene contrato, Dexie v3, fakes y backup v2 publicados; falta dominio de venta a crédito y el cálculo de caja.

## Bloqueos / observaciones
- La suite completa requiere permiso ampliado en este entorno: las pruebas CLI de `context-pack` usan `spawnSync` y el sandbox responde `EPERM`.
- `npm audit` reporta vulnerabilidades; P5-05 está diferida.

## Para revisión humana
- `16632f1` — contratos finales y Dexie v2.
- `5bc818d` — contrato de instantáneas y fakes.
- `eb6f8f0`, `9578c98`, `c28514a` — transacciones de respaldo/restauración y credenciales/permisos.
- `7c5aea3` — recuperación de acceso dentro de transacción.
- `f02436f` — compra atómica y movimientos de inventario dentro de transacción.
- `a95683a` — permisos e identidad del vendedor.
- `caf188d` — contrato C-5; implementación P2-02 — costos redactados por permiso.
- `6d3798e`, `b2602e6` — contrato C-4 y acción `change_own_password` (P2-03).
- `53d2401` — implementación P2-03 (RF-SEG-06).
- `62886dc` — implementación P2-02: costos redactados por permiso.
- `8e8f53e` — implementación P2-04: bloqueo e inactividad, con el ticket montado.

## Siguiente paso exacto
1. P6-08 dominio/caja: escribir pruebas rojas para ventas dentro/fuera del límite, idempotencia y arqueo (crédito no aumenta efectivo; abono cash sí). Implementar validación de cliente/saldo en `SalesService` y cálculo de `CashSessionSummary` usando pagos con fecha dentro del turno; mantener stock, venta y movimientos atómicos.

## Decisiones y supuestos
- P1-07 y tareas marcadas `[DIFERIDA]` siguen fuera del alcance.
- RF-RPT-03 sigue pendiente según `docs/TRAZABILIDAD.md`; ejecutar P6-08 a P6-10 sujeto a confirmación de esa matriz.
- RF-SEG-04 queda parcial solo por administración remota; los datos locales tienen límites de seguridad.
- P5-01: regla aprobada para dinero: un solo separador decimal, `1.234,50` rechazado y tope Bs 1.000.000.000.

## Última verificación
- P6-08 contrato C-9 ✅ 2026-12-07: prueba de tipos escrita primero; commit `a787616` publicado.
- P6-08 storage ✅ 2026-12-07: migración v2→v3 y snapshot, prueba roja primero; `src/storage/storage.test.ts` 16/16 y `git diff --check`; commit `3180842` publicado.
- P6-08 fakes ✅ 2026-12-07: 314 pruebas/29 archivos de Cash, Inventory, Purchases, Reports y Sales; lint y diff check verdes; commit `0bfcd72` publicado.
- P6-08 backup ✅ 2026-12-07: v2 exporta cliente/abono/crédito, importa v1 a tablas vacías; pruebas de Backup 20/20 y lint verdes; commit `62fec05` publicado. `npm run typecheck` aún falla solo en ventas y caja, descrito arriba.
- P6-01 ✅ 2026-12-07: `git diff --check`; comprobado que las reglas y requisitos agregados conservan texto previo y solo añaden contenido.
- P5-03 ✅ 2026-12-07: `npm run lint`, `npm run typecheck`, `npm run test` (502/502), `npm run build`; grep del criterio vacío.
- P5-01 ✅: 506 pruebas/53 archivos en su VC; lint, typecheck y build verdes.
- P2-06 ✅: VC 501 pruebas/52 archivos y build; prueba manual de Vendedor confirmó costos ocultos, Reportes ausente del menú y `#/reportes` redirigido a Vender.
