# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: docs(plan): cierra compuerta F1 (P1-08)
- Remoto sincronizado: pendiente de publicar (origin configurado)

## Estado
- Fase actual: F2 · Tareas hechas: 10 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: ninguna

## Hecho desde el último checkpoint
- P1-06: compras, lotes, movimientos y abono inicial se guardan en una sola transacción; una línea inválida revierte todo. `isRealIsoDate` valida fechas reales y la memoria de pruebas revierte al fallar.
- VR P1-06 repetida: 26 pruebas de compras/fechas, lint y typecheck verdes.
- P1-08: VC verde: lint, typecheck, suite (478 pasaron, 1 todo) y build.
- Se corrigieron fixtures/asserts afectados por la compra atómica: `PurchasesScreen` ahora prepara productos en el almacenamiento de prueba y verifica movimientos persistidos; el test del API público reconoce `receiveLotIntoTx`.
- Se marcaron P1-08 y T-023 como completadas. T-023 cumple criterios funcionales con el flujo transaccional nuevo.
- Los artefactos sin seguimiento encontrados al relevar (`docs/PLAN-CORRECCION (1).md`, copia antigua con tareas desmarcadas, y `repomix-output.xml`, 24 MB) están preservados en `stash@{0}`: `relevo: artefactos sin verificar ajenos a P1-06`.

## En progreso
- Ninguno.

## Bloqueos / fallos observados
- La primera suite completa en sandbox falló en dos pruebas CLI de `context-pack` porque `spawnSync` fue bloqueado con `EPERM`; ejecutada con permiso ampliado, esas pruebas pasaron. No es un fallo de código.
- `npm run build` emite el aviso existente de chunk JavaScript >500 kB; build termina correctamente.
- `npm audit` reporta vulnerabilidades; queda para P5-05 (diferida).

## Para revisión humana
- `16632f1` — contratos finales y Dexie v2.
- `5bc818d` — contrato de instantáneas y fakes.
- `eb6f8f0`, `9578c98`, `c28514a` — transacciones de respaldo/restauración y credenciales/permisos.
- `7c5aea3` — recuperación de acceso dentro de transacción.
- `f02436f` — compra atómica y movimientos de inventario dentro de transacción.

## Siguiente paso exacto
1. Ejecutar P2-01: pruebas rojas para vendedor A/B, sesión bloqueada, producto inactivo y líneas duplicadas con stock insuficiente; implementar validación de permisos y datos en `registerSale`.
2. VR: pruebas tocadas, lint y typecheck; commit con `Plan-Task: P2-01`; actualizar HANDOFF.

## Decisiones y supuestos
- P1-08 pasó sin ejecutar P1-07, que sigue opcional `[B]`.
- RF-RPT-03 sigue confirmado como faltante según `docs/TRAZABILIDAD.md`; se mantiene P6-08 a P6-10.
- RF-SEG-04 queda parcial solo por administración remota; los datos locales tienen límites de seguridad.

## Última verificación
- VC: ✅ 2026-12-07; 52 archivos, 478 pruebas pasaron, 1 todo; build OK.
- Comando: `npm run lint && npm run typecheck && npm run test && npm run build` (test/build reejecutados fuera del sandbox por restricción EPERM de spawnSync).
