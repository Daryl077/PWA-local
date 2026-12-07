# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-06 23:10 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: fix(app): la fecha de hoy se calcula al operar y cambia a medianoche (R-02) (P1-01)
- Remoto sincronizado: no (rama aún sin publicar)

## Estado
- Fase actual: F1 · Tareas hechas: 4 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: P1-02 — Contrato C-1: instantáneas del almacenamiento

## Hecho (desde el último checkpoint)
- P1-01: creado `src/shared/use-today.ts` (refresco a medianoche de La Paz, `focus` y `visibilitychange`) y prueba con timers falsos.
- `AppServices.today` reemplazado por `getToday: () => IsoDate`; `AppRoot` ya no congela la fecha.
- `App` usa `useToday()` y entrega la fecha viva a las rutas; la ruta de venta ya no pasa `today` a `SalesScreen`.
- `SalesScreen` resuelve `today ?? todayInLaPaz()` dentro de `checkout()`; la prop `today` queda solo para pruebas.
- Prueba nueva de `SalesScreen`: vende a las 23:59 y rechaza con `INSUFFICIENT_STOCK` a las 00:01 sin recargar.

## En progreso (cambios sin terminar)
- Ninguno.

## Bloqueos / último fallo
- Ninguno. `npm audit` reporta 14 vulnerabilidades; queda para P5-05 (diferida).
- `src/app.test.tsx` tuvo un timeout aislado bajo carga en la primera corrida completa; la segunda pasó.

## Siguiente paso exacto
1. Ejecutar P1-02: agregar `exportSnapshot()` y `restoreSnapshot(snapshot)` a `Storage` y `StorageSnapshot` al contrato, documentarlo en `docs/CONTRATOS.md` y actualizar los fakes (commit 1).
2. Implementar en Dexie con una transacción de lectura y otra de escritura todo-o-nada (commit 2), con las pruebas de ida y vuelta, borrado de sobrantes y rollback.

## Decisiones y supuestos tomados
- El hook vive una sola vez en `App` para no duplicar temporizadores; las rutas reciben la fecha viva por `RouteContext.today`.
- La ruta `#/vender` no pasa `today` a `SalesScreen`: la fecha se calcula al cobrar para no depender de un render previo.
- `resolveToday` usa `ctx.today ?? ctx.services?.getToday()` como respaldo para pruebas de rutas.
- **RF-RPT-03 confirmado ❌:** P6-08 a P6-10 se ejecutan.
- RF-SEG-04 queda 🟡 solo por la administración remota (fuera del alcance local).
- RNF-PLA-06 no puede marcarse ✅ hasta terminar P1-02 a P1-04.

## Última verificación
- VR archivos tocados: ✅ · VC: ✅ (2026-12-06; 52 archivos, 461 pruebas + 2 todo)
- Comando: `npm run lint && npm run typecheck && npm run test && npm run build`
