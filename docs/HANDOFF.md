# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-06 23:43 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: feat(backup): el Dueño conserva su acceso al importar (P1-04)
- Remoto sincronizado: no (rama aún sin publicar)

## Estado
- Fase actual: F1 · Tareas hechas: 7 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: P1-05 — Red de seguridad: recuperar acceso

## Hecho (desde el último checkpoint)
- P1-04: `BackupServiceImpl(storage, auth)` valida `make_backup` al exportar e importar.
- Al importar, el Dueño que importa desde otro dispositivo conserva su contraseña si el respaldo trae su mismo nombre normalizado; su registro toma el `id/role/active` del respaldo.
- Si no hay coincidencia, el importador se conserva tal cual; los demás usuarios quedan con `passwordHash: ''`.
- Al terminar la importación se cierra la sesión y la pantalla de ingreso muestra el aviso con la cantidad de cuentas que necesitan contraseña nueva.
- Una cuenta con hash vacío recibe el error `ACCOUNT_NEEDS_PASSWORD_RESET` con el texto pedido.
- Prueba de extremo a extremo con `StorageImpl`: Dueño nuevo (otro `id`) importa, vuelve a entrar con su contraseña actual, sus ventas/cajas apuntan a usuarios existentes y un Vendedor del respaldo no puede entrar.
- Se eliminó el `it.todo` del respaldo y se agregó la prueba de permisos del Vendedor en `services.test.ts`.

## En progreso (cambios sin terminar)
- Ninguno.

## Bloqueos / último fallo
- Ninguno. `npm audit` reporta 14 vulnerabilidades; queda para P5-05 (diferida).
- `src/app.test.tsx` tuvo timeouts aislados bajo carga en corridas anteriores; la corrida completa de P1-04 pasó.

## Siguiente paso exacto
1. Ejecutar P1-05: leer `src/app-root.tsx`, `src/features/auth/domain/first-run.ts`, `src/features/auth/ui/FirstRunGate.tsx` y `password.ts`.
2. Exportar `isValidPasswordHash(text)` y crear `needsOwnerRecovery(users)`: verdadero si no hay ningún Dueño activo con hash válido.
3. Si es verdadero, mostrar `RecoverAccessScreen` (contraseña nueva validada con Zod, mínimo 8) antes del login; al fijarla, permitir entrar. Probar el estado roto y el estado sano.

## Decisiones y supuestos tomados
- Se amplió el resultado de `importBackup` con `usersNeedingPassword` (cambio aditivo de contrato, documentado en `docs/CONTRATOS.md`) para que la interfaz muestre la cantidad exacta.
- `exportBackup` lanza un error si falta el permiso porque su contrato devuelve un `Blob`; la pantalla ya lo muestra como error de exportación.
- El aviso posterior a la importación viaja por `onLogout(message)` hasta `AppRoot`, que lo pasa a `LoginScreen`.
- La restauración reemplaza todas las tablas en una transacción; `restoreSnapshot` sigue siendo el único lugar que vacía tablas append-only.
- **RF-RPT-03 confirmado ❌:** P6-08 a P6-10 se ejecutan.
- RF-SEG-04 queda 🟡 solo por la administración remota (fuera del alcance local).
- RNF-PLA-06 no puede marcarse ✅ hasta terminar P1-05.

## Última verificación
- VR archivos tocados: ✅ · VC: ✅ (2026-12-06; 52 archivos, 467 pruebas + 1 todo)
- Comando: `npm run lint && npm run typecheck && npm run test && npm run build`
