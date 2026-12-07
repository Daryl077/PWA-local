# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: feat(auth): recuperar el acceso del Dueño sin contraseña (P1-05)
- Remoto sincronizado: no (rama aún sin publicar)

## Estado
- Fase actual: F1 · Tareas hechas: 9 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: P1-08 — COMPUERTA F1

## Hecho (desde el último checkpoint)
- P1-05: `isValidPasswordHash(text)` valida un hash PBKDF2 completo.
- `needsOwnerRecovery(users)` devuelve verdadero si no hay ningún Dueño activo con hash válido.
- `FirstRunGate` revisa primero si existe Dueño; si existe pero está roto, muestra `RecoverAccessScreen` antes del login.
- `recoverOwnerAccess` valida con Zod (mínimo 8), guarda el hash y reactiva al Dueño dentro de una transacción. Si ya hay un Dueño activo válido, rechaza la operación aunque se llamara por fuera de la interfaz.
- Pruebas: contraseña válida/inválida, detección y recuperación sobre `StorageImpl`, reactivación, rechazo cuando no hace falta, pantalla de recuperación y flujo completo en `AppRoot` desde una BD con `passwordHash: ''` hasta entrar a Vender.
- Con Dueño sano la pantalla de recuperación no aparece.
- P1-06: `registerPurchase` ejecuta lotes + compra + abono inicial dentro de **una** `storage.transaction`. Si cualquier línea falla (lote vencido sin aceptar, producto inexistente, fecha inválida), se lanza error que provoca rollback de Dexie y no queda nada a medias.
- `isRealIsoDate(text)` en `src/shared/dates.ts` valida calendario real (rechaza 2026-02-30 etc.) con 7 pruebas.
- `receiveLotIntoTx(input, repos, now, newId)` extraído de inventario: crea lote + movimiento de ingreso dentro de una transacción ajena (sin abrir la suya propia).
- `MemoryStorage.transaction` (purchases testing) hace snapshot + `replaceAll(previous)` si `work` lanza, para rollback en pruebas sin Dexie.
- Pruebas de atomicidad con `StorageImpl` real + `fake-indexeddb`: (a) 3.ª línea vencida → cero lotes/movimientos/compras; (b) compra válida persiste lotes, movimientos, compra y abono inicial en `supplierPayments`.

## En progreso (cambios sin terminar)
- Ninguno.

## Bloqueos / último fallo
- Ninguno. `npm audit` reporta 14 vulnerabilidades; queda para P5-05 (diferida).
- `src/app.test.tsx` tuvo timeouts aislados bajo carga en corridas anteriores; la corrida completa de P1-05 pasó.

## Siguiente paso exacto
1. Ejecutar P1-08: **VC** (`npm run lint && npm run typecheck && npm run test && npm run build`), actualizar `MEMORY.md` (≤50 líneas), marcar en `docs/TAREAS.md` solo lo que sea verdad (conservar formato `**T-0XX …**`), commit y `git tag plan-f1-done`.
2. Luego continuar con P2-01 (ventas validan permisos y datos).

## Decisiones y supuestos tomados
- La recuperación solo se muestra si no hay un Dueño activo con hash válido; la comprobación también se repite dentro de la transacción de recuperación.
- Se recupera el primer Dueño activo (o el primero si todos están inactivos) y se reactiva; no se crean cuentas nuevas.
- **RF-RPT-03 confirmado ❌:** P6-08 a P6-10 se ejecutan.
- RF-SEG-04 queda 🟡 solo por la administración remota (fuera del alcance local).
- RNF-PLA-06 queda ✅: exportación/restauración atómica y recuperación de acceso completadas.

## Última verificación
- VR archivos tocados: ✅ · VC: ✅ (2026-12-06; 52 archivos, 472 pruebas + 1 todo, build OK)
- Comando: `npm run lint && npm run typecheck && npm run test && npm run build`
