# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-07 (America/La_Paz)
- Rama: plan/correccion-total · Último commit: fix(inventory): oculta costos en servicios y vistas (P2-02)
- Remoto sincronizado: pendiente de publicar

## Estado
- Fase actual: F2 · Tareas hechas: 12 de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: ninguna

## Hecho desde el último checkpoint
- P2-02 (RF-SEG-02): `listProducts`, `listLots` y `listExpiringLots` deciden la visibilidad del costo con `auth.can('view_costs')`. `ProductView` y `LotView` devuelven `costCents`/`unitCostCents: null` al no tener permiso.
- `viewerRole` de `listExpiringLots` queda deprecado/ignorado. Las vistas de Inventario, POS y Compras aceptan costos nulos.
- Pruebas de vendedor/dueño y rol informado contradictorio; pruebas de ProductScreen y LotList con los costos ocultos.
- Contrato C-5 separado en `caf188d`; implementación verificada con VR: 126 pruebas, lint y typecheck verdes.
- P2-01 sigue completado en `a95683a`; P1-08 y tag `plan-f1-done` publicados.
- `docs/TAREAS.md` queda sin cambios: T-017 sigue pendiente porque incluye más trabajo de inventario.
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

## Siguiente paso exacto
1. Ejecutar P2-03: contrato C-4 para restablecer contraseña de Vendedor (solo Dueño) y cambiar la propia contraseña.
2. Probar autorización del Dueño, rechazo al Vendedor, invalidez de contraseña anterior y recuperación de cuenta con hash vacío.
3. Presentar el plan de archivos/commits y esperar confirmación antes de cambiar el contrato compartido.

## Decisiones y supuestos
- P1-07 sigue opcional `[B]`; no se implementó.
- RF-RPT-03 sigue faltante según `docs/TRAZABILIDAD.md`; P6-08 a P6-10 se mantienen.
- RF-SEG-04 queda parcial solo por administración remota; los datos locales tienen límites de seguridad.

## Última verificación
- VR P2-02: ✅ 2026-12-07; 126 pruebas afectadas, lint y typecheck.
- Comando: `npx vitest run src/features/inventory/contracts.test.ts src/features/inventory/domain/inventory-catalog-service.test.ts src/features/inventory/domain/inventory-service.test.ts src/features/inventory/domain/inventory-unified-service.test.ts src/features/inventory/ui/InventoryScreen.test.tsx src/features/inventory/ui/LotList.test.tsx src/features/inventory/ui/LotScreen.test.tsx src/features/inventory/ui/ProductScreen.test.tsx src/features/purchases/ui/PurchasesScreen.test.tsx src/features/sales/ui/sales-screen.test.tsx src/app/services.test.ts && npm run lint && npm run typecheck`.
