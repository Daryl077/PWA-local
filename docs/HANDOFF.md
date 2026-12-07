# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: cierre de P5-01 dinero compartido (`Plan-Task: P5-01`)
- Remoto sincronizado: sí, hasta `9c9ccbd`

## Estado
- Fase actual: F2 completa · Tareas hechas: 16 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: P5-03 · Eliminar código residual

## Hecho desde el último checkpoint
- P2-02 (RF-SEG-02): `listProducts`, `listLots` y `listExpiringLots` deciden la visibilidad del costo con `auth.can('view_costs')`. `ProductView` y `LotView` devuelven `costCents`/`unitCostCents: null` al no tener permiso.
- `viewerRole` de `listExpiringLots` queda deprecado/ignorado. Las vistas de Inventario, POS y Compras aceptan costos nulos.
- Pruebas de vendedor/dueño y rol informado contradictorio; pruebas de ProductScreen y LotList con los costos ocultos.
- Contrato C-5 separado en `caf188d`; implementación verificada con VR: 126 pruebas, lint y typecheck verdes.
- P2-01 sigue completado en `a95683a`; P1-08 y tag `plan-f1-done` publicados.
- `docs/TAREAS.md` queda sin cambios: T-017 sigue pendiente porque incluye más trabajo de inventario.
- P2-03 (RF-SEG-06): el Dueño restablece claves de Vendedor; cada usuario autenticado puede cambiar la propia verificando la actual. Contraseña nueva: 8–128 caracteres, distinta de la actual.
- La contraseña se guarda con PBKDF2; una cuenta de Vendedor con hash vacío puede iniciar sesión después del restablecimiento. “Mi cuenta” y SellersScreen muestran errores y confirmación de guardado.
- Contrato C-4 publicado en `6d3798e`; corrección contractual de `Action` en `b2602e6` tras hallar que faltaba en el primer commit. La suite afectada pasó: 187 pruebas; lint, typecheck y `git diff --check` verdes.
- RF-SEG-06 documentado en `docs/REQUISITOS-AÑADIDOS.md`.
- P2-04 (RF-SEG-07, RNF-PLA-09): bloqueo automático 5 minutos por defecto, 0 desactiva; actividad de puntero/teclado reinicia el temporizador. La app queda oculta e inerte pero montada para conservar el ticket. El Dueño edita `auto-lock-minutes` en Seguridad de Respaldo.
- El valor se guarda en la tabla `settings` existente; no hubo cambio de contrato ni de Dexie. VR: 35 pruebas, lint, typecheck y diff check verdes.
- P2-06 manual: como Vendedor, el menú solo mostró Vender/Caja/Inventario; Inventario mostró el precio de un producto ficticio y omitió su costo; la ruta directa `#/reportes` redirigió a Vender. Sin ventas ni lotes creados.
- Para comprobar la redacción visual se creó una categoría y un producto ficticios temporales (precio Bs 100, costo Bs 40); quedan para limpiar junto con las cuentas de prueba al finalizar.
- RF-SEG-06/P2-03: la primera VC detectó una espera de 1 s para el error al usar la contraseña anterior; se amplió a 10 s en `b620a01`.
- P2-04: la segunda VC detectó otra espera de 1 s para el error de desbloqueo; se amplió a 10 s en `e49cd56`. `src/app.test.tsx` pasó 7/7, lint y typecheck; P2-04 está `[x]`.
- P2-06 cerrada: VC final verde (lint, typecheck, 501 pruebas/52 archivos y build); prueba manual de Vendedor confirmó costos ocultos, Reportes ausente del menú y `#/reportes` redirigido a Vender. Se creó `plan-f2-done`.
- Datos temporales a limpiar al finalizar: cuenta Vendedor de prueba, categoría y producto ficticios (precio Bs 100, costo Bs 40). No se creó ningún lote ni venta.
- P5-01: `src/shared/money.test.ts` falló inicialmente porque faltaba el módulo; agregado `src/shared/money.ts`. 5 pruebas pasan, lint y typecheck verdes. Regla aprobada: un solo separador decimal; `1.234,50` se rechaza; tope Bs 1.000.000.000.
- P5-01 micro-paso 2: caja usa el helper; ventas y compras mantienen sus exportaciones públicas como reexportaciones; mensajes de compras usan `formatCents`. Pruebas focalizadas: 58/58; lint y typecheck verdes.
- P5-01 completa: caja, ventas, compras, Inventario y Reportes usan el helper común; `Intl.NumberFormat('es-BO')` aparece solo en `src/shared/money.ts`; compras ya no usa `toFixed(2)` en errores. VC: 506 pruebas/53 archivos, lint, typecheck y build verdes.
- Artefactos ajenos preservados en `stash@{0}`: `relevo: artefactos sin verificar ajenos a P1-06`.

## En progreso
- Ninguno.

## Bloqueos / observaciones
- La suite completa requiere permiso ampliado en este entorno porque pruebas CLI de `context-pack` usan `spawnSync` y el sandbox responde `EPERM`.
- `npm run build` emite aviso de chunk JavaScript >500 kB, pero termina correctamente.
- `npm audit` reporta vulnerabilidades; queda para P5-05 (diferida).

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
1. Iniciar P5-03: leer solo los archivos que lista la tarea y escribir primero pruebas para el código residual que se eliminará.
2. Quitar `cash-summary.ts` y su test, `demo-seed.ts`, `InventoryRoute.tsx`, `PrototypeScreen.tsx`, expectativas de prototipo e `it.todo` ya resueltos; ejecutar su VR.

## Decisiones y supuestos
- P1-07 sigue opcional `[B]`; no se implementó.
- RF-RPT-03 sigue faltante según `docs/TRAZABILIDAD.md`; P6-08 a P6-10 se mantienen.
- RF-SEG-04 queda parcial solo por administración remota; los datos locales tienen límites de seguridad.

## Última verificación
- VC P2-06 ✅ 2026-12-07: `npm run lint && npm run typecheck && npm run test && npm run build`; 501 pruebas/52 archivos. Build correcto con aviso existente de chunk JavaScript >500 kB.
- Manual P2-06 ✅ 2026-12-07: costos ocultos con producto ficticio; Reportes ausente del menú y acceso directo redirigido a Vender.
- VR correctivas P2-03/P2-04 ✅: `src/app.test.tsx` (7/7), lint y typecheck; commits `b620a01` y `e49cd56`.
- VR P5-01 micro-paso 1 ✅: `npm run test -- src/shared/money.test.ts` (5/5), `npm run lint`, `npm run typecheck`.
- VR P5-01 micro-paso 2 ✅: pruebas focalizadas de dinero, caja, ventas y compras (58/58), lint y typecheck.
- VC P5-01 ✅: `npm run lint && npm run typecheck && npm run test && npm run build`; 506 pruebas/53 archivos. Build correcto con aviso de chunk JavaScript >500 kB.
- Criterio P5-01 ✅: pruebas de `money.ts` (5/5), negativos, monto agrupado rechazado y tope; el grep encuentra `Intl.NumberFormat('es-BO')` solo en `src/shared/money.ts`.
