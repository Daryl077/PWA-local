# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: `plan/correccion-total` · Último commit funcional: `7ba7812` (P5-03)
- Remoto sincronizado hasta `4c41cc2` en `origin/plan/correccion-total`.

## Estado
- Fase F2 completa · 17 de 31 tareas `[A]`/`[B]` hechas.
- P5-03 cerrado. Siguiente: P6-01, registrar supuestos y requisitos efectivamente implementados.

## Hecho en este checkpoint
- P5-03 eliminó `cash-summary.ts` y su prueba, `demo-seed.ts`, `InventoryRoute.tsx` y `PrototypeScreen.tsx`.
- Se actualizó el test de ventas que aún nombraba Prototipo. `src/app.test.tsx` no tenía expectativas de Prototipo y no había ningún `it.todo` ejecutable pendiente.
- Criterio: `rg -n 'Prototipo|cardCents|demo-seed' src` sin resultados.
- VR: pruebas focalizadas 30/30; suite completa 502/502 en 52 archivos; lint, typecheck, `git diff --check` y build verdes. Build conserva el aviso existente de chunk JS >500 kB.
- Commit: `7ba7812` (`Plan-Task: P5-03`).
- Los registros temporales de prueba del navegador siguen pendientes de limpieza al final: cuenta de Vendedor, categoría y producto inventados (precio Bs 100, costo Bs 40); no hay lote ni venta. No registrar credenciales aquí.

## En progreso
- Ninguna.

## Bloqueos / observaciones
- La suite completa requiere permiso ampliado en este entorno: las pruebas CLI de `context-pack` usan `spawnSync` y el sandbox responde `EPERM`.
- `npm audit` reporta vulnerabilidades; P5-05 está diferida.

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
1. Empezar P6-01. Registrar A-1 y A-12 en `docs/REGLAS.md` como supuestos adoptados; crear en `docs/REQUISITOS-AÑADIDOS.md` solo los requisitos nuevos ya implementados (RF-SEG-06 y RF-SEG-07). No editar `docs/Requerimientos.md`.

## Decisiones y supuestos
- P1-07 y tareas marcadas `[DIFERIDA]` siguen fuera del alcance.
- RF-RPT-03 sigue pendiente según `docs/TRAZABILIDAD.md`; ejecutar P6-08 a P6-10 sujeto a confirmación de esa matriz.
- RF-SEG-04 queda parcial solo por administración remota; los datos locales tienen límites de seguridad.
- P5-01: regla aprobada para dinero: un solo separador decimal, `1.234,50` rechazado y tope Bs 1.000.000.000.

## Última verificación
- P5-03 ✅ 2026-12-07: `npm run lint`, `npm run typecheck`, `npm run test` (502/502), `npm run build`; grep del criterio vacío.
- P5-01 ✅: 506 pruebas/53 archivos en su VC; lint, typecheck y build verdes.
- P2-06 ✅: VC 501 pruebas/52 archivos y build; prueba manual de Vendedor confirmó costos ocultos, Reportes ausente del menú y `#/reportes` redirigido a Vender.
