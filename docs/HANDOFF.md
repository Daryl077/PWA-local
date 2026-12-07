# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-06 23:31 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: feat(backup): la restauración reemplaza todos los datos (RNF-PLA-06) (P1-03)
- Remoto sincronizado: no (rama aún sin publicar)

## Estado
- Fase actual: F1 · Tareas hechas: 6 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: P1-04 — Credenciales al importar (el Dueño no queda fuera)

## Hecho (desde el último checkpoint)
- P1-03: `exportBackup` lee una instantánea consistente con `storage.exportSnapshot()`.
- `importBackup` valida el JSON con Zod y reemplaza todo con `storage.restoreSnapshot()`.
- Se eliminaron `addMissing`, `clearRepository`, `replaceRepositoryTables` y el uso de `storage.transaction` dentro del respaldo.
- Prueba nueva: tras exportar, se agregan una venta y un ingreso posteriores; al importar, esas ventas y movimientos desaparecen y el stock por lote queda igual al del respaldo.

## En progreso (cambios sin terminar)
- Ninguno.

## Bloqueos / último fallo
- Ninguno. `npm audit` reporta 14 vulnerabilidades; queda para P5-05 (diferida).
- `src/app.test.tsx` tuvo un timeout aislado bajo carga en una corrida anterior; la corrida completa de P1-03 pasó.

## Siguiente paso exacto
1. Ejecutar P1-04: leer `src/features/backup/domain/backup-service.ts`, `src/app/services.ts`, `src/features/auth/domain/auth-service.ts` y `src/features/auth/ui/LoginScreen.tsx`.
2. Inyectar `auth` en `BackupServiceImpl`, verificar `auth.can('make_backup')` al exportar e importar, y reemplazar el `it.todo` de `services.test.ts`.
3. Al importar, conservar el hash del importador si el respaldo trae un usuario con el mismo nombre normalizado; los demás quedan sin contraseña. Probar el flujo completo con `StorageImpl`, cerrar sesión y mostrar el mensaje indicado.

## Decisiones y supuestos tomados
- La restauración ya no mezcla tablas: reemplaza el contenido completo en una sola transacción, incluido lo append-only.
- `restoreSnapshot` es el único lugar que vacía tablas append-only; los repositorios normales siguen sin permitir borrado.
- El respaldo sigue sin exportar `passwordHash`; al importar se usa el hash vacío salvo la regla de credenciales de P1-04.
- **RF-RPT-03 confirmado ❌:** P6-08 a P6-10 se ejecutan.
- RF-SEG-04 queda 🟡 solo por la administración remota (fuera del alcance local).
- RNF-PLA-06 no puede marcarse ✅ hasta terminar P1-04.

## Última verificación
- VR archivos tocados: ✅ · VC: ✅ (2026-12-06; 52 archivos, 465 pruebas + 2 todo)
- Comando: `npm run lint && npm run typecheck && npm run test && npm run build`
