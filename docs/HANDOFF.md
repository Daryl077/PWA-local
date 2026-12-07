# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: feat(sales): valida permisos y líneas de venta (P2-01)
- Remoto sincronizado: pendiente de publicar

## Estado
- Fase actual: F2 · Tareas hechas: 11 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: ninguna

## Hecho desde el último checkpoint
- P2-01 (RF-SEG-02, RF-POS-01): `registerSale` exige `auth.can('sell')` y que `sellerId` sea el de la sesión; rechaza productos inexistentes/inactivos; fusiona líneas repetidas antes de asignar lotes y limita a 10.000 unidades por línea y por producto fusionado.
- `createAppServices` inyecta el mismo `AuthService` en ventas. Se reemplazó el `it.todo` por una prueba con sesión bloqueada real.
- Pruebas rojas antes de implementar: vendedor A/B, sesión bloqueada, producto inactivo, líneas repetidas con stock insuficiente y límite de cantidad.
- VR P2-01: 28 pruebas, lint y typecheck verdes.
- P1-08 sigue completo: VC verde (478 pruebas pasaron, 1 todo; build OK), commit `d2ff18b`, tag `plan-f1-done`, publicado en origin.
- Artefactos ajenos preservados en `stash@{0}`: `relevo: artefactos sin verificar ajenos a P1-06`.

## En progreso
- Ninguno.

## Bloqueos / observaciones
- La suite completa debe ejecutarse con permiso ampliado en este entorno porque dos pruebas CLI de `context-pack` necesitan `spawnSync` y el sandbox responde `EPERM`.
- `npm run build` emite aviso de chunk JavaScript >500 kB, pero termina correctamente.
- `npm audit` reporta vulnerabilidades; queda para P5-05 (diferida).

## Para revisión humana
- `16632f1` — contratos finales y Dexie v2.
- `5bc818d` — contrato de instantáneas y fakes.
- `eb6f8f0`, `9578c98`, `c28514a` — transacciones de respaldo/restauración y credenciales/permisos.
- `7c5aea3` — recuperación de acceso dentro de transacción.
- `f02436f` — compra atómica y movimientos de inventario dentro de transacción.
- `feat(sales): valida permisos y líneas de venta (P2-01)` — permisos e identidad del vendedor.

## Siguiente paso exacto
1. Ejecutar P2-02: contrato C-5 y pruebas para que `listProducts`, `listLots` y `listExpiringLots` no revelen costos numéricos al Vendedor.
2. Leer únicamente `src/contracts/services.ts`, servicio/catálogo de inventario, sus pruebas/fakes y las pantallas indicadas en P2-02.
3. Antes de tocar el contrato, presentar el plan de cambios y esperar confirmación según `AGENTS.md`.

## Decisiones y supuestos
- P1-07 sigue opcional `[B]`; no se implementó.
- RF-RPT-03 sigue faltante según `docs/TRAZABILIDAD.md`; P6-08 a P6-10 se mantienen.
- `docs/TAREAS.md` conserva T-019 pendiente: la corrección de `registerSale` no completa el módulo POS entero.

## Última verificación
- VR: ✅ 2026-12-07; `sales-service.test.ts` y `services.test.ts`, lint y typecheck.
- Comando: `npx vitest run src/features/sales/domain/sales-service.test.ts src/app/services.test.ts && npm run lint && npm run typecheck`.
