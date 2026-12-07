# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: implementación P2-04 (`Plan-Task: P2-04`)
- Remoto sincronizado: sí, con este checkpoint

## Estado
- Fase actual: F2 · Tareas hechas: 14 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: ninguna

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

## Siguiente paso exacto
1. Ejecutar P2-06 (compuerta F2): VC completa y revisión manual de permisos/costos para Vendedor.
2. Añadir bajo “Para revisión humana” todos los commits de contratos, Dexie, transacciones y permisos; publicar `plan-f2-done` si VC pasa.

## Decisiones y supuestos
- P1-07 sigue opcional `[B]`; no se implementó.
- RF-RPT-03 sigue faltante según `docs/TRAZABILIDAD.md`; P6-08 a P6-10 se mantienen.
- RF-SEG-04 queda parcial solo por administración remota; los datos locales tienen límites de seguridad.

## Última verificación
- VR P2-04: ✅ 2026-12-07; 35 pruebas afectadas, lint, typecheck y diff check.
- Comando: `npx vitest run src/app.test.tsx src/app/routes.test.tsx src/app/shell.test.tsx src/features/backup/ui/BackupScreen.test.tsx && npm run lint && npm run typecheck && git diff --check`.
