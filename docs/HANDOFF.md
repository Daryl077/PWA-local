# HANDOFF — se sobrescribe en cada checkpoint

- Actualizado: 2026-12-09 (America/La_Paz)
- Rama: `plan/correccion-total`
- Estado: F0 completo; suite completa y VC verdes. El siguiente paso es P6-23.
- Commit previo a F0: `c47c017 fix: correcciones previas a F0`.
- Commit F0: se registra en el commit que contiene este HANDOFF; trailer `Plan-Task: F0`.
- No se hizo push.

## Hecho

- Quitados el módulo Clientes, el pago a crédito de ventas, el reporte de cuentas por cobrar y sus rutas, servicios, fakes y pruebas. El crédito con proveedores se mantiene.
- Agregados contratos y validación de `ProductPresentation`, `Combo`, `ProductImage` JPEG/base64 y unión discriminada `SaleLine` con movimientos enlazados.
- Dexie v4 agrega solo `presentations`, `combos` y `productImages`; v1–v3 no se editaron. Las tablas heredadas de clientes siguen declaradas y sus filas sobreviven la migración, pero no aparecen en repositorios, instantáneas ni respaldo.
- Instantáneas y respaldo v3 incluyen las entidades nuevas. Se migran respaldos v1/v2 sin saldos de clientes; los respaldos v2 con datos de clientes o ventas a crédito se rechazan para evitar perder esos saldos.
- `docs/Requerimientos.md`, `docs/REGLAS.md`, `docs/CONTRATOS.md` y la sección 0.5 del plan están actualizados. P6-08 a P6-10 quedan diferidas. P6-23 y P6-24 son las siguientes tareas [A].

## Verificación

- `npm run lint`: verde.
- `npm run typecheck`: verde.
- `npm run test`: 532/532 en 52 archivos.
- `npm run build`: verde; queda el aviso de chunk principal mayor a 500 kB.
- `git diff --check`: verde.

## Para revisión humana

- Contratos F0, líneas de venta y esquema de respaldo: este commit F0.
- Dexie v3 heredado (clientes): `3180842`; Dexie v4 nuevo: este commit F0.
- Ventas/caja transaccionales: `79220f4` (P3-04), `6811a2d` (P3-05).
- Contratos y permisos revisados en P2: `6d3798e`, `b2602e6`, `53d2401`; cierre P2-06: `0d1d83c`.
- Compuerta P1-08: `d2ff18b`.

## Decisiones y riesgos a revisar

- El cálculo de ganancias actual solo procesa líneas de producto; P6-24 debe definir y probar el reparto de ingresos/costos de presentaciones y combos.
- El importador conserva validación histórica v2 para detectar saldos de clientes y rechazarlos; no los descarta ni los restaura en el nuevo modelo.
- La base de datos SQLite queda a cargo de otra rama.

## Siguiente paso exacto

- Empezar P6-23: gestión de presentaciones, imágenes JPEG y combos contra los contratos F0; prueba primero. No iniciar P6-24 hasta cerrar P6-23.
