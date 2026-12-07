# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-06 23:48 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: feat(auth): recuperar el acceso del Dueño sin contraseña (P1-05)
- Remoto sincronizado: no (rama aún sin publicar)

## Estado
- Fase actual: F1 · Tareas hechas: 8 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: P1-06 — Compra atómica

## Hecho (desde el último checkpoint)
- P1-05: `isValidPasswordHash(text)` valida un hash PBKDF2 completo.
- `needsOwnerRecovery(users)` devuelve verdadero si no hay ningún Dueño activo con hash válido.
- `FirstRunGate` revisa primero si existe Dueño; si existe pero está roto, muestra `RecoverAccessScreen` antes del login.
- `recoverOwnerAccess` valida con Zod (mínimo 8), guarda el hash y reactiva al Dueño dentro de una transacción. Si ya hay un Dueño activo válido, rechaza la operación aunque se llamara por fuera de la interfaz.
- Pruebas: contraseña válida/inválida, detección y recuperación sobre `StorageImpl`, reactivación, rechazo cuando no hace falta, pantalla de recuperación y flujo completo en `AppRoot` desde una BD con `passwordHash: ''` hasta entrar a Vender.
- Con Dueño sano la pantalla de recuperación no aparece.

## En progreso (cambios sin terminar)
- Ninguno.

## Bloqueos / último fallo
- Ninguno. `npm audit` reporta 14 vulnerabilidades; queda para P5-05 (diferida).
- `src/app.test.tsx` tuvo timeouts aislados bajo carga en corridas anteriores; la corrida completa de P1-05 pasó.

## Siguiente paso exacto
1. Ejecutar P1-06: leer `src/features/purchases/domain/purchases-service.ts`, su prueba, `src/features/purchases/testing/memory-storage.ts` y `src/shared/dates.ts`.
2. Escribir primero la prueba roja: una compra con varias líneas donde la tercera falla no debe dejar stock de las dos primeras; reenviar la misma compra no duplica stock.
3. Implementar la compra completa en una sola `storage.transaction` (líneas, lotes/movimientos y compra), reutilizando las reglas existentes de recepción.
4. Verificar con VR, luego VC, marcar P1-06 `[x]`, actualizar este HANDOFF y commit con `Plan-Task: P1-06`.

## Decisiones y supuestos tomados
- La recuperación solo se muestra si no hay un Dueño activo con hash válido; la comprobación también se repite dentro de la transacción de recuperación.
- Se recupera el primer Dueño activo (o el primero si todos están inactivos) y se reactiva; no se crean cuentas nuevas.
- **RF-RPT-03 confirmado ❌:** P6-08 a P6-10 se ejecutan.
- RF-SEG-04 queda 🟡 solo por la administración remota (fuera del alcance local).
- RNF-PLA-06 queda ✅: exportación/restauración atómica y recuperación de acceso completadas.

## Última verificación
- VR archivos tocados: ✅ · VC: ✅ (2026-12-06; 52 archivos, 472 pruebas + 1 todo, build OK)
- Comando: `npm run lint && npm run typecheck && npm run test && npm run build`
