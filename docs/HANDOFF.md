# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: 2026-12-08 (America/La_Paz)
- Rama: `plan/correccion-total` · Siguiente tarea: P7-06 (compuerta final, pruebas manuales pendientes)
- Código P6-10 `c3bd212` publicado en `origin/plan/correccion-total`.

## Estado
- Fases F2, F5 y F6 completas · 30 de 31 tareas `[A]`/`[B]` hechas; F7 sigue abierta.
- P1-07, P3-04, P3-05, P4-01, P4-02, P5-06, P5-07, P6-01, P6-08, P6-09, P6-10, P6-21 y P6-22 cerrados. La persona responsable aceptó cinco Must en 🟡 como limitaciones documentadas.

## Hecho en este checkpoint
- P6-10 (micro-paso 1): `CustomersScreen` permite al Dueño crear/editar y activar/desactivar clientes, consultar saldos y registrar abonos en efectivo o QR confirmado. El test cubre rol, alta/edición/estado y abono completo hasta saldo Bs 0,00. Exportada por `features/sales/index.ts`.
- P6-10 (micro-paso 2): POS incluye pago Crédito, selector de clientes activos y crédito disponible; el cobro se deshabilita sin cliente o si el saldo no cubre el ticket. La prueba registra una venta a crédito con disponible suficiente.
- P6-10 (micro-paso 3): `AppServices` construye `CustomersServiceImpl` sobre el Storage compartido; la ruta `#/vender` inyecta el servicio, y `#/clientes` usa `manage_purchases`, por lo que el Vendedor no la recibe.
- P6-10 (micro-paso 4): Reportes muestra cuentas por cobrar por cliente, total y buckets 0–30/31–60/61–90/+90 días; consulta `getReceivables(today)` al abrir. La prueba mantiene el tab oculto para Vendedor.
- P6-10 (micro-paso 5): prueba integrada de UI produce una venta a crédito en POS, carga esa misma venta en Clientes, registra el abono QR completo y confirma saldo pendiente Bs 0,00.
- P6-08: contrato C-9 en `a787616` (`Customer`, pago `credit`, `CustomerPayment` append-only, `CustomersService`, repositorios/snapshot y campos nuevos del resumen de caja).
- P6-08: `eab3ceb` deja opcional `creditDays` al crear un cliente; el servicio aplica los 15 días predeterminados de R-12.
- P6-08: `3638f00` implementa `CustomersServiceImpl` con permisos en dominio, vista reducida para POS, saldo calculado y alta/edición; 5 pruebas focalizadas.
- P6-08: `28bc2aa` exporta `CustomersServiceImpl` y agrega `createCustomersFake`; pruebas del fake incluidas.
- P6-09: contrato C-10 en `116e10f`; `registerPayment` usa `sell`, exige caja abierta para efectivo, confirmación manual de QR y rechaza montos sobre el saldo.
- `f3b9487` registra abonos de forma transaccional con identidad y fecha del usuario activo.
- `0c236a0` agrega `ReportsService.getReceivables(today)`: calcula buckets 0–30, 31–60, 61–90 y +90 desde vencimiento, aplicando abonos FIFO a la deuda más antigua.
- El contrato reutiliza permisos existentes: `manage_purchases` para altas/edición y `view_stock` para la vista reducida de cliente del POS.
- Dexie v3 en `3180842`: tablas `customers` y `customerPayments`, repositorios, lista transaccional, exportación/restauración y migración desde v2.
- Storage VR: `npx vitest run src/storage/storage.test.ts` (16/16), incluye preservación de datos v2, tablas nuevas en transacción y round-trip con cliente/abono.
- Los fakes de Cash, Inventory, Purchases, Reports y Sales ya conservan clientes/abonos en repositorios, transacciones y snapshots; pruebas focalizadas de las cinco áreas 314/314 y lint verdes. Commit `0bfcd72`.
- Backup v2 exporta las tablas nuevas y pagos `credit`; al importar v1 agrega clientes y abonos vacíos. La migración compartida también la usa el fake. Suite de Backup 20/20 y lint verdes; commit `62fec05`.
- `SalesService` acepta crédito, valida cliente activo y disponible dentro de la transacción, deriva vencimiento desde `today` y conserva idempotencia. Pruebas 23/23; commit `089033d`.
- `CashSessionSummary` separa ventas a crédito y abonos cash; solo efectivo de ventas y abonos del turno afecta el esperado. Cash y pantalla muestran el desglose; pruebas 29/29, lint y typecheck verdes; commit `87ecce9`.
- P6-01 documentó A-1 como R-12 (crédito a clientes) y A-12 como R-13 (restauración y contraseña del Dueño), bajo “Supuestos adoptados (confirmar con el dueño del negocio)”.
- `docs/REQUISITOS-AÑADIDOS.md` confirma que los requisitos nuevos implementados son RF-SEG-06 y RF-SEG-07; RF-RPT-03 es existente y no se modificó en `docs/Requerimientos.md`.
- `docs/TRAZABILIDAD.md` marca RF-RPT-03 ✅ tras completar P6-10: gestión de clientes, crédito en POS, abonos, reporte y permisos por rol.
- VR documental: cambios de `docs/REGLAS.md` y `docs/REQUISITOS-AÑADIDOS.md` solo agregan texto; `git diff --check` verde.
- Los commits de P6-01 llevan `Plan-Task: P6-01`.
- P5-03 se revalidó al relevo: grep sin resultados, 30 pruebas focalizadas, lint y typecheck verdes.
- P5-03 eliminó `cash-summary.ts` y su prueba, `demo-seed.ts`, `InventoryRoute.tsx` y `PrototypeScreen.tsx`.
- Se actualizó el test de ventas que aún nombraba Prototipo. `src/app.test.tsx` no tenía expectativas de Prototipo y no había ningún `it.todo` ejecutable pendiente.
- Criterio: `rg -n 'Prototipo|cardCents|demo-seed' src` sin resultados.
- VR: pruebas focalizadas 30/30; suite completa 502/502 en 52 archivos; lint, typecheck, `git diff --check` y build verdes. Build conserva el aviso existente de chunk JS >500 kB.
- Commit: `7ba7812` (`Plan-Task: P5-03`).
- Los registros temporales de prueba del navegador siguen pendientes de limpieza al final: cuenta de Vendedor, categoría y producto inventados (precio Bs 100, costo Bs 40); no hay lote ni venta. No registrar credenciales aquí.

## En progreso
- P4-01 quedó cerrada: el esquema valida enteros y rangos, fechas reales, IDs únicos, relaciones entre registros y sumas de venta/compra. La importación limita el archivo a 50 MiB antes de leerlo y conserva la migración v1 → v2.
- P4-02 quedó cerrada: el archivo se valida y se resumen fecha y conteos antes de importar; la app exporta la copia previa, permite confirmar que se guardó o que no hace falta y luego pide un segundo consentimiento para reemplazar. La eliminación de productos usa un diálogo accesible compartido.
- P5-06 quedó cerrada: destino documentado en `docs/RELEASE.md` (GitHub Pages, `https://daryl077.github.io/PWA-local/`); Vite usa `base: '/PWA-local/'` y los recursos del `index.html` y manifest son relativos. `preview` devolvió 200 para la app, manifest, íconos PWA y `apple-touch-icon` bajo el subdirectorio.
- P5-07 quedó cerrada: README cubre uso, requisitos, comandos, instalación móvil, respaldo, seguridad local y destino; T-017…T-023 están marcadas hechas según código/pruebas. T-024 permanece pendiente porque falta verificar offline manualmente en teléfono real.
- P6-22 quedó cerrada: compuerta F6 pasó VC completa y se creó la etiqueta `plan-f6-done`.
- P7-06: `docs/RELEASE.md` contiene la lista manual de Apéndice D (puntos 2 y 3) y todas las tareas `[DIFERIDA]` como trabajo futuro. La app ya está publicada en `https://daryl077.github.io/PWA-local/`; se verificó que abre en “Primer uso”. La compuerta final sigue abierta hasta completar y registrar las pruebas en Android/iPhone y el simulacro de restauración; todavía no crear `entrega-2026-12-14`.
- P3-05 quedó cerrada: apertura, resumen de caja y guardado del cierre se serializan con transacciones; cierre y venta concurrentes dejan el efectivo esperado coherente. Las explicaciones se recortan y las diferencias se muestran en Bs.
- P3-04 quedó cerrada: la búsqueda de duplicado, consulta de caja abierta, lectura PEPS y persistencia de movimientos/venta ocurren dentro de `storage.transaction`; los errores de negocio fuerzan rollback.
- P6-10 quedó cerrada y marcada `[x]` después de pasar VC completa.
- P6-21 quedó marcada `[x]` el 2026-12-08 por decisión expresa de la persona responsable: se aceptan como limitaciones los cinco Must en 🟡. Las razones están en `docs/TRAZABILIDAD.md` y `docs/RELEASE.md`.
- RNF-PLA-01 y RNF-PLA-05 siguen pendientes de prueba manual en teléfono real (persona, 13 dic). Cuando la persona confirme ambas, cambiar sus estados a ✅.
- P1-07 cerrado en tres micro-pasos: contrato C-2 (`0e8681a`), dominio (`d51676d`) y UI. Pruebas rojas primero; contrato, servicio y pantalla suman 40/40 pruebas, lint y typecheck verdes. Compra y abono conservan su ID al reintentar; botones bloqueados mientras guardan; el saldo se valida dentro de la transacción.
- Siguiente tarea del orden `[A]`: P7-06. T-024 y RNF-PLA-01/05 siguen pendientes de prueba offline manual en teléfono real.

## Bloqueos / observaciones
- Las pruebas CLI de `context-pack` usan `spawnSync`: dentro del sandbox fallan por `EPERM`; con permisos ampliados pasaron 10/10.
- RNF-PLA-05: el preview arrancó en `localhost:4174` (4173 ocupado). El navegador integrado de CUA sí cargó la pantalla “Primer uso”, pero no ofrece un control para activar modo offline. El navegador host administrado bloqueó la misma URL con “Your organization doesn’t allow you to view this site”; no se recargó offline ni se comprobó el service worker/cache. Se detuvo el preview sin crear cuentas ni datos.
- P6-21 cerrada por aceptación expresa de las limitaciones; no se inventó ni implementó administración remota. Las pruebas manuales de RNF-PLA-01/05 y la medición de RNF-PLA-04 siguen como trabajo futuro.
- `npm audit` reporta vulnerabilidades; P5-05 está diferida.

## Para revisión humana
- `16632f1` — contratos finales y Dexie v2.
- `5bc818d` — contrato de instantáneas y fakes.
- `eb6f8f0`, `9578c98`, `c28514a` — transacciones de respaldo/restauración y credenciales/permisos.
- `7c5aea3` — recuperación de acceso dentro de transacción.
- `f02436f` — compra atómica y movimientos de inventario dentro de transacción.
- `79220f4` — asignación PEPS, validación de caja y persistencia de venta/movimientos dentro de una transacción (P3-04).
- `6811a2d` — apertura/cierre atómicos y resumen de caja dentro de la transacción (P3-05).
- `a95683a` — permisos e identidad del vendedor.
- `caf188d` — contrato C-5; implementación P2-02 — costos redactados por permiso.
- `6d3798e`, `b2602e6` — contrato C-4 y acción `change_own_password` (P2-03).
- `53d2401` — implementación P2-03 (RF-SEG-06).
- `62886dc` — implementación P2-02: costos redactados por permiso.
- `8e8f53e` — implementación P2-04: bloqueo e inactividad, con el ticket montado.
- `a787616`, `eab3ceb` — contrato C-9 y plazo predeterminado de crédito (P6-08).
- `3180842` — tablas de clientes/abonos y transacción atómica en Dexie v3 (P6-08).
- `4c1f44a` — esquema estricto, referencias y tamaños del respaldo v1/v2 (P4-01).
- `089033d`, `87ecce9` — transacciones de venta a crédito y resumen de caja (P6-08).
- `3638f00` — permisos y administración de clientes en `CustomersService` (P6-08).
- `116e10f` — contrato C-10 para abonos y antigüedad de saldos (P6-09).
- `f3b9487` — abonos dentro de transacción y permiso `sell` (P6-09).
- `0c236a0` — reporte de cuentas por cobrar y saldos FIFO por vencimiento (P6-09).

## Siguiente paso exacto
1. Ejecutar las casillas pendientes de `docs/RELEASE.md` en teléfonos Android/iPhone reales y completar el simulacro de restauración con datos inventados. Anotar resultados en la lista. Después reejecutar VC; si la Definición de entrega se cumple, cerrar P7-06 y crear `entrega-2026-12-14`. Mantener RNF-PLA-01/05 en 🟡 hasta confirmación de la persona.

## Decisiones y supuestos
- Las tareas `[DIFERIDA]` siguen fuera del alcance; las `[B]` pendientes se ejecutan según la sección 0.5.
- RF-RPT-03 queda ✅ según `docs/TRAZABILIDAD.md`; P6-21 se cerró por la decisión expresa documentada en el plan.
- RF-SEG-04 y RNF-PLA-03 quedan parciales como limitaciones aceptadas: fuera de alcance por arquitectura local acordada con el dueño.
- P5-01: regla aprobada para dinero: un solo separador decimal, `1.234,50` rechazado y tope Bs 1.000.000.000.

## Última verificación
- P7-06 preparación 2026-12-08: `docs/RELEASE.md` lista todos los P-[DIFERIDA] y los pasos manuales de Apéndice D 2–3. VC verde: lint, typecheck, suite 550/550 en 54 archivos, build y `git diff --check`; MEMORY sigue en 36 líneas. P7-06 y el tag final permanecen pendientes hasta ejecutar las pruebas en Android/iPhone y el simulacro de restauración al final.
- P7-06 publicación 2026-12-08: PR #3 integrado en `main`; CI pasó lint, typecheck, 550/550 pruebas y build. GitHub Pages usa el origen **GitHub Actions**; el primer intento, lanzado antes de guardar ese origen, falló; el reintento pasó en 38 s. La URL abre en la pantalla “Primer uso”. Siguen pendientes las pruebas manuales en Android/iPhone y el simulacro de restauración; no crear aún la etiqueta final.
- P6-22 2026-12-08: VC verde: lint, typecheck, suite 550/550 en 54 archivos, build PWA y `git diff --check`. Se crea el tag `plan-f6-done` en el commit de la compuerta.
- P5-07 2026-12-08: `scripts/context-pack.test.mjs` pasó 10/10 con permisos ampliados; VC: lint, typecheck, suite 550/550 en 54 archivos, build y `git diff --check` verdes. README/TAREAS/MEMORY/HANDOFF alineados; MEMORY 36 líneas. T-017…T-023 hechas; T-024 queda pendiente por falta de prueba offline manual. Se creó el tag de compuerta `plan-f5-done`.
- P5-06 2026-12-08: `npm run build`, `npm run preview` bajo `/PWA-local/`; index, manifest, íconos 192/512 y `apple-touch-icon` respondieron HTTP 200. Suite 550/550 en 54 archivos, lint, typecheck y `git diff --check` verdes. Build conserva aviso del bundle principal >500 kB.
- P4-02 2026-12-08: las pruebas nuevas de importación sin confirmación, copia previa generada antes de importar, fecha/conteos del respaldo y confirmación de eliminación fallaron antes del cambio; pruebas focalizadas 12/12, suite completa 550/550 en 54 archivos, lint, typecheck, build y `git diff --check` verdes. Build conserva aviso del bundle principal >500 kB.
- P4-01 2026-12-08: seis pruebas nuevas fallaron antes del cambio y pasan después; respaldo 15/15, suite completa 548/548 en 54 archivos, lint, typecheck, build y `git diff --check` verdes. El build conserva el aviso de chunk principal >500 kB (649 kB).
- P3-05 2026-12-08: las pruebas de apertura doble, carrera de cierre con venta y explicación de espacios fallaron antes del cambio; caja 25/25 y suite completa 542/542 en 54 archivos, lint, typecheck, build y `git diff --check` verdes. El build conserva el aviso de chunk principal >500 kB.
- P3-04 2026-12-08: las tres pruebas nuevas fallaron antes del cambio; con Dexie real, ventas, inventario y API pública 30/30, lint, typecheck y build verdes. Suite completa: 536/539 en la primera corrida; los dos casos `context-pack` que fallaron por bloqueo de `spawnSync` pasaron luego 10/10 con permisos ampliados y la suite de ventas/API pasó 30/30 tras retirar una exportación accidental. `git diff --check` verde. El build conserva el aviso de chunk principal >500 kB.
- P1-07 2026-12-08: 40/40 pruebas de contrato, dominio y UI; lint, typecheck y `git diff --check` verdes. Tres pruebas de dominio y dos de UI fallaron antes de sus cambios y pasaron después.
- P1-07 dominio 2026-12-08: tres pruebas focalizadas rojas antes de implementar; servicio completo 18/18, lint y typecheck verdes; `git diff --check` verde.
- P6-21 2026-12-08: cinco motivos actualizados en `docs/TRAZABILIDAD.md`; limitaciones y trabajo futuro registrados en `docs/RELEASE.md`; decisión humana reflejada en el plan. Se mantienen RF-SEG-04, RNF-PLA-01, RNF-PLA-03, RNF-PLA-04 y RNF-PLA-05 en 🟡. `git diff --check` verde.
- Relevo 2026-12-07: estado inicial limpio en `plan/correccion-total`; P6-10 (“flujo completo venta a crédito → abono → saldo 0” y VC) revalidada: lint, typecheck, test 530/530 en 54 archivos y build verdes. Build mantiene aviso de chunk JS 642,96 kB. Preview en `localhost:4174`; pantalla “Primer uso” carga en CUA, pero RNF-PLA-05 queda sin verificar por los bloqueos de navegador descritos arriba.
- P6-10 Clientes (micro-paso 1) ✅ 2026-12-07: `customers-screen.test.tsx` + `customers-service.test.ts` 11/11; lint, typecheck y `git diff --check` verdes. El primer typecheck con el test rojo falló solo por el componente aún inexistente, como se esperaba en TDD.
- P6-10 POS (micro-paso 2) ✅ 2026-12-07: `sales-screen.test.tsx` incluye prueba de venta a crédito con cliente y disponible; VR conjunta temporal ventas/rutas/composición 29/29, lint, typecheck y `git diff --check` verdes.
- P6-10 shell (micro-paso 3) ✅ 2026-12-07: rutas, composición y POS 29/29; lint, typecheck y `git diff --check` verdes. La ruta `#/clientes` aparece al Dueño y queda fuera de las rutas del Vendedor.
- P6-10 Reportes (micro-paso 4) ✅ 2026-12-07: `ReportsScreen.test.tsx` 3/3; lint, typecheck y `git diff --check` verdes. Verifica `today`, los cuatro rangos de saldo exactos y que Vendedor no vea Cuentas por cobrar.
- P6-10 flujo integrado (micro-paso 5) ✅ 2026-12-07: test de POS → venta crédito → Clientes → abono QR completo → saldo Bs 0,00, verde.
- P6-10 ✅ 2026-12-07: VC completa verde; lint, typecheck, Vitest verbose 530/530 en 54 archivos y build PWA exitoso. Permanece el aviso conocido de chunk JS 642,96 kB (>500 kB).
- P6-21 auditoría 2026-12-07: revisada la matriz completa de `docs/TRAZABILIDAD.md`; cinco Must siguen 🟡 con causa explícita. No se cambió la prioridad ni el alcance de ningún requisito. Criterio `ningún Must pendiente` aún no se cumple.
- P6-21 RNF-PLA-05 2026-12-07: intento de preview para prueba offline detenido porque la sesión no tiene acceso al navegador; no se registró como evidencia ni se cambió la trazabilidad.
- Relevo: criterio P6-09 reejecutado en `customers-service.test.ts` + `reports-service.test.ts`, 24/24; lint verde. Typecheck inicial se bloqueó por el import TDD todavía rojo de P6-10 y quedó verde tras implementar el componente.
- P6-09 ✅ 2026-12-07: VR focal 43/43 en 4 suites; suite completa 525/525 en 53 archivos; lint, typecheck y build verdes. Cubre pago mayor al saldo, permisos, caja/QR, centavos exactos y los cuatro rangos de antigüedad. Build conserva el aviso de chunk JS >500 kB.
- P6-08 ✅ 2026-12-07: cumplimiento del “Listo cuando” verificado; 7 suites focalizadas 89/89, suite completa 518/518 en 53 archivos, lint, typecheck y build verdes. Incluye crédito dentro/fuera del límite, idempotencia, resumen de efectivo/abonos, backup v2 y migración/snapshot Dexie v3. Build conserva el aviso de chunk JS >500 kB.
- Relevo 2026-12-07: P6-01 revalidada; `git show --format= --check dfa80ee` verde y su diff de `docs/REGLAS.md`/`docs/REQUISITOS-AÑADIDOS.md` solo agrega contenido.
- P6-08 ventas/caja ✅ 2026-12-07: ventas 23/23, caja y pantalla 29/29, lint, typecheck y `git diff --check` verdes. Commits `089033d` y `87ecce9`.
- P6-08 contrato C-9 ✅ 2026-12-07: prueba de tipos escrita primero; commit `a787616` publicado.
- P6-08 storage ✅ 2026-12-07: migración v2→v3 y snapshot, prueba roja primero; `src/storage/storage.test.ts` 16/16 y `git diff --check`; commit `3180842` publicado.
- P6-08 fakes ✅ 2026-12-07: 314 pruebas/29 archivos de Cash, Inventory, Purchases, Reports y Sales; lint y diff check verdes; commit `0bfcd72` publicado.
- P6-08 backup ✅ 2026-12-07: v2 exporta cliente/abono/crédito, importa v1 a tablas vacías; pruebas de Backup 20/20 y lint verdes; commit `62fec05` publicado. `npm run typecheck` aún falla solo en ventas y caja, descrito arriba.
- P6-01 ✅ 2026-12-07: `git diff --check`; comprobado que las reglas y requisitos agregados conservan texto previo y solo añaden contenido.
- P5-03 ✅ 2026-12-07: `npm run lint`, `npm run typecheck`, `npm run test` (502/502), `npm run build`; grep del criterio vacío.
- P5-01 ✅: 506 pruebas/53 archivos en su VC; lint, typecheck y build verdes.
- P2-06 ✅: VC 501 pruebas/52 archivos y build; prueba manual de Vendedor confirmó costos ocultos, Reportes ausente del menú y `#/reportes` redirigido a Vender.
