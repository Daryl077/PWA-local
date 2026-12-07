# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-06 23:21 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: feat(storage): instantáneas atómicas de exportación y restauración (RNF-PLA-06) (P1-02)
- Remoto sincronizado: no (rama aún sin publicar)

## Estado
- Fase actual: F1 · Tareas hechas: 5 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: P1-03 — La restauración reemplaza de verdad

## Hecho (desde el último checkpoint)
- P1-02: `StorageSnapshot` y `exportSnapshot()`/`restoreSnapshot()` agregados al contrato y documentados en `docs/CONTRATOS.md`.
- Implementación Dexie: exportación en una transacción de lectura; restauración en una transacción de escritura que vacía todas las tablas y carga la instantánea (todo o nada).
- Los cinco almacenamientos en memoria (`inventory`, `reports`, `sales`, `purchases`, `cash`) implementan las instantáneas y rechazan ids repetidos.
- Pruebas nuevas en `storage.test.ts`: ida y vuelta por las 12 tablas, borrado de sobrantes append-only y rollback con id duplicado.

## En progreso (cambios sin terminar)
- Ninguno.

## Bloqueos / último fallo
- Ninguno. `npm audit` reporta 14 vulnerabilidades; queda para P5-05 (diferida).
- `src/app.test.tsx` tuvo un timeout aislado bajo carga en una corrida anterior; la corrida completa de P1-02 pasó.

## Siguiente paso exacto
1. Ejecutar P1-03: leer `src/features/backup/domain/backup-service.ts`, `backup-service.test.ts` y `fake.ts`.
2. Hacer que `exportBackup` use `exportSnapshot()` e `importBackup` use `restoreSnapshot()`; eliminar `addMissing`, `clearRepository` y `replaceRepositoryTables`.
3. Prueba: dispositivo con ventas posteriores al respaldo → importar → esas ventas desaparecen y el stock de cada lote coincide con la suma de movimientos del respaldo.

## Decisiones y supuestos tomados
- `StorageSnapshot` es un arreglo explícito por cada tabla de `Repositories`, para que el compilador obligue a incluir las tablas nuevas.
- `restoreSnapshot` es el único lugar que vacía tablas append-only; los repositorios normales siguen sin permitir borrado.
- La restauración usa `bulkAdd`, así un id duplicado aborta la transacción y Dexie revierte el borrado previo.
- **RF-RPT-03 confirmado ❌:** P6-08 a P6-10 se ejecutan.
- RF-SEG-04 queda 🟡 solo por la administración remota (fuera del alcance local).
- RNF-PLA-06 no puede marcarse ✅ hasta terminar P1-02 a P1-04.

## Última verificación
- VR archivos tocados: ✅ · VC: ✅ (2026-12-06; 52 archivos, 464 pruebas + 2 todo)
- Comando: `npm run lint && npm run typecheck && npm run test && npm run build`
