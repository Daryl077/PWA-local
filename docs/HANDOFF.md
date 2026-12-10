# HANDOFF — se sobrescribe en cada checkpoint

- Actualizado: 2026-12-10 (America/La_Paz)
- Rama: `plan/correccion-total`
- Estado: integración I1 y documentación I2 terminadas. No se hizo push.
- Este checkpoint incluye el commit `Plan-Task: I2`.

## Hecho

- F0 quitó clientes, el pago de venta a crédito y cuentas por cobrar. Se mantiene el crédito con proveedores (`RF-COM-07`).
- A1–A5 reemplazaron Dexie por SQLite WASM en un Web Worker con `opfs-sahpool`; la app usa `SqliteStorage`. No hay migración de datos antiguos.
- El esquema SQLite está en `user_version` 3: v1 esquema completo; v2 triggers de inmutabilidad; v3 columna `normal_unit_price_cents` para el precio normal de componentes de combo.
- I1 integró ambas ramas. Se resolvió el único conflicto en `sales-service.ts`, conservando presentaciones/combos y usando en las transacciones los repositorios recibidos, incluida la sesión de caja.
- Las pruebas de integración SQLite cubren PEPS de presentación entre dos lotes, combo, caja, ganancias y respaldo con imagen/presentación/combo/líneas de venta.
- P6-23 y P6-24 quedan marcadas completas en `docs/PLAN-CORRECCION.md`.

## Verificación

- `npm run lint`: verde; `npm run typecheck`: verde; `npm run build`: verde.
- `npm run test`: 594/594, 60 archivos; 445,96 s.
- El build conserva el aviso de chunk principal de 608,91 kB.
- La prueba manual offline en teléfono no se ha hecho; RNF-PLA-01 y RNF-PLA-05 siguen 🟡.

## Para revisión humana

- Contratos y retiro de clientes: `b43a45c` (F0).
- Driver, esquema y migraciones SQLite: `58f12c4` (A2).
- Repositorios y transacciones SQLite: `c812551` (A3).
- Conexión SQLite a la app/PWA: `b10451e` (A5).
- Integración de ramas: `eb5bf05`, `96ab85d`; precio normal de combo/migración v3: `ab8e90f`, `a6b32ab`; integración de venta y respaldo: `b684d06` (I1).
- Contratos y permisos P2: `a95683a`, `caf188d`, `62886dc`, `6d3798e`, `b2602e6`, `53d2401`, `8e8f53e`, `0d1d83c`.

## Riesgos y pendientes

- Revisar con cuidado los contratos SQL/mapeos de líneas de combo y las transacciones ligadas a sus repositorios.
- Hacer las pruebas manuales de Android/iPhone y simulacro de restauración indicados en `docs/RELEASE.md` antes de cerrar P7-06.

## Siguiente paso exacto

- Completar la lista manual de Android/iPhone y el simulacro de restauración de `docs/RELEASE.md`; registrar resultados antes de cerrar P7-06 o cambiar RNF-PLA-01/RNF-PLA-05 a ✅.
