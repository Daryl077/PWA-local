# TAREAS.md

Cada tarea es una sesión o carril paralelo. Tamaño máximo sugerido por micro-paso: unos 5 archivos y 150 líneas nuevas.
Estado: `[ ]` pendiente, `[x]` hecha. La rama de cada tarea es `feat/T-0XX-nombre` o `feat/agent-N-nombre`.
Quien integra (hace merge) actualiza este archivo y `MEMORY.md`. En una rama de tarea no se editan.

## Cimientos y Calidad
- [x] **T-001 Proyecto base**
  - Responsable: Persona 1. Depende de: nada.
  - Objetivo: proyecto Vite con React y TypeScript estricto, scripts de `package.json` según AGENTS.md y `.gitignore`.
  - Requisitos: RNF-PLA-01.
  - Criterios: `npm run dev` y `npm run build` funcionan. Existen las carpetas `src/contracts`, `src/storage`, `src/features`, `src/shared` y `scripts` (con `.gitkeep`).
- [x] **T-002a Linter y Formato**
  - Responsable: Persona 1. Depende de: T-001.
  - Objetivo: ESLint con configuración plana (sin `any`, límite de complejidad) y Prettier.
  - Criterios: `npm run lint` pasa correctamente.
- [x] **T-002b Framework de Pruebas**
  - Responsable: Persona 1. Depende de: T-002a.
  - Objetivo: Vitest y Testing Library con una prueba de ejemplo.
  - Criterios: `npm run test` pasa.
- [x] **T-005 Almacenamiento local**
  - Responsable: Persona 1. Depende de: T-002b.
  - Objetivo: `src/contracts/storage.ts` con las interfaces `Repository`, `AppendOnlyRepository` y `Storage` de CONTRATOS.md. La implementación actual es SQLite WASM en `src/storage/sqlite/`, con migraciones versionadas y una base de datos del dispositivo.
  - Requisitos: RNF-PLA-05.
  - Criterios: pruebas de lectura, escritura, migración y transacción que se deshace si falla; `MemoryDriver` se usa en pruebas.

## Fase 1: Seguridad y Roles Locales (Persona 1)
- [x] **T-015a Tipos y Contratos del Dominio**
  - Responsable: Persona 1. Depende de: T-005.
  - Objetivo: Crear `src/contracts/` con los tipos base y las interfaces esenciales de CONTRATOS.md para desbloquear el dominio (rompe el ciclo con T-010).
  - Criterios: Typecheck pasa y los contratos básicos están disponibles.
- [x] **T-010 Roles y permisos en el dominio**
  - Responsable: Persona 1. Depende de: T-015a.
  - Objetivo: tipos `Role` y `Action` y función `can(role, action)` en `src/features/auth/domain/`.
  - Requisitos: RF-SEG-02, RF-SEG-04.
  - Criterios: pruebas que confirman que el Vendedor no puede ver costos ni administrar usuarios.
- [x] **T-011 Hash de contraseñas**
  - Responsable: Persona 1. Depende de: T-002b.
  - Objetivo: función para guardar y verificar contraseñas con Web Crypto (PBKDF2).
  - Requisitos: RF-SEG-01.
  - Criterios: la contraseña nunca se guarda en texto plano. Una contraseña errónea falla con un mensaje claro.
- [x] **T-012 Primer uso: crear al Dueño**
  - Responsable: Persona 1. Depende de: T-005, T-010, T-011.
  - Objetivo: pantalla que crea el usuario Dueño la primera vez que se abre la app.
  - Requisitos: RF-SEG-01.
  - Criterios: solo se puede crear un Dueño. Validación de entradas con Zod.
- [x] **T-013a Autenticación (Login / Logout)**
  - Responsable: Persona 1. Depende de: T-012.
  - Objetivo: Implementar inicio de sesión y cierre de sesión de forma independiente de la UI pesada.
  - Requisitos: RF-SEG-01.
  - Criterios: Permite autenticar credenciales correctamente mediante contratos.
- [x] **T-013b Protección y Bloqueo Rápido**
  - Responsable: Persona 1. Depende de: T-013a.
  - Objetivo: bloqueo rápido de la sesión y protección de rutas.
  - Requisitos: RF-SEG-01, RNF-PLA-09.
  - Criterios: las pantallas protegidas no se abren sin sesión. El Vendedor no ve las pantallas del Dueño.
- [x] **T-014 Gestión de vendedores**
  - Responsable: Persona 1. Depende de: T-013b.
  - Objetivo: el Dueño crea, activa y desactiva vendedores.
  - Requisitos: RF-SEG-03.
  - Criterios: un vendedor desactivado no puede iniciar sesión. Solo el Dueño accede a esta pantalla.
- [x] **T-015b Fakes de Servicios**
  - Responsable: Persona 1. Depende de: T-014, T-005.
  - Objetivo: Implementar los fakes en memoria para `InventoryService`, `CashService`, `SalesService` y `BackupService`.
  - Criterios: Cada fake tiene una prueba mínima y permite iniciar el trabajo de la Persona 2.

## En paralelo desde el inicio (Persona 2)
- [x] **T-003 Estilos y diseño base**
  - Responsable: Persona 2. Depende de: T-001.
  - Objetivo: Tailwind CSS 4 con el plugin de Vite y un diseño base con barra de navegación inferior en celular y lateral en tablet.
  - Requisitos: RNF-PLA-02.
  - Criterios: se ve bien a 360 px y a 768 px de ancho. Botones de al menos 44 px.
- [x] **T-004 PWA instalable**
  - Responsable: Persona 2. Depende de: T-001.
  - Objetivo: vite-plugin-pwa con manifest e íconos de prueba.
  - Requisitos: RNF-PLA-01, RNF-PLA-05.
  - Criterios: tras `npm run build` y `npm run preview`, la app se puede instalar y carga sin conexión.
- [x] **T-006 Almacenamiento persistente**
  - Responsable: Persona 2. Depende de: T-004, T-005.
  - Objetivo: pedir almacenamiento persistente al iniciar y mostrar en una pantalla "Estado del sistema" si se concedió y cuánto espacio se usa.
  - Requisitos: RNF-PLA-06.
  - Criterios: la pantalla muestra ambos datos y maneja el caso en que el navegador no lo permite.
- [x] **T-007 Regla de importaciones entre módulos**
  - Responsable: Persona 2. Depende de: T-002b.
  - Objetivo: una regla de ESLint que impida importar archivos internos de otro módulo. Debe permitir solo `index.ts` y `src/contracts/`.
  - Criterios: una prueba o ejemplo que demuestre que importar un archivo interno falla el lint, y que importar desde `index.ts` pasa.
- [x] **T-008 Integración continua**
  - Responsable: Persona 2. Depende de: T-002b.
  - Objetivo: flujo de GitHub Actions que corre `lint`, `typecheck`, `test` y `build` en cada PR, con Node 22.
  - Criterios: un PR con un error de lint lo bloquea.
- [x] **T-009 Paquete de contexto para chat web**
  - Responsable: Persona 2. Depende de: T-001.
  - Objetivo: `scripts/context-pack.mjs` (Node, sin dependencias) y el script `npm run context`.
  - Criterios: una prueba confirma que el paquete incluye cada sección y avisa el tamaño aproximado.

## Inventario base (completado)
- [x] **INV-010a Pantalla de categorías** (`CategoryForm`, `CategoryList`, `CategoryScreen`)
- [x] **INV-011 Modelo de lote y movimientos de stock** (`lot.ts`, `stock-movement.ts`, `stock-logic.ts`)
- [x] **INV-012 Servicio de inventario y almacenamiento de lotes** (`LotInventoryServiceImpl`)
- [x] **INV-013 Pantalla de lotes e ingreso de mercadería** (`LotForm`, `LotList`, `LotScreen`)

## Ola 0 — Saneamiento y contratos
- [x] **T-016 Ola 0: Saneamiento, contratos finales y preparación de carriles**
  - Responsable: Integrador. Depende de: T-015b, INV-013.
  - Objetivo: Ignorar `.kilo/` y `.worktrees/` en lint/vitest, cerrar `src/contracts/` y `docs/CONTRATOS.md` (incluyendo `listLots`, `listMovements`, `listExpenses`, `getSessionSummary`, `listSales`, `PurchasesService`, `ReportsService`), y preparar los carriles. La persistencia inicial se reemplazó por SQLite en A1–A5; su estado actual se documenta en I1/I2.
  - Requisitos: RF-COM-01, RF-COM-03, RF-COM-07, RNF-PLA-05.
  - Criterios: `npm run lint`, `npm run typecheck`, `npm run test` y `npm run build` pasan; prueba de migración v1->v2 conserva datos.

## Ola 1 — 7 Carriles en paralelo (worktrees independientes)
- [x] **T-017 Carril 1: Inventario completo (servicio unificado, CRUD Productos, Alertas e InventoryScreen)**
  - Responsable: Agente 1 (`feat/agent-1-inventory`, ruta exclusiva `src/features/inventory/**`). Depende de: T-016.
  - Objetivo: Unificar `InventoryServiceImpl` completo (catálogo + lotes + `listLots` + `listMovements`), implementar `ProductList`/`ProductForm`/`ProductScreen`, `ExpirationAlerts` (solo Dueño) e `InventoryScreen` con pestañas filtradas por permisos y sin `demo-seed`.
  - Requisitos: RF-INV-01, RF-INV-04, RF-INV-05, RF-SEG-02, RF-SEG-04.
  - Criterios: Vendedor no ve `costCents` ni alertas; Dueño opera CRUD completo; todo exportado en `src/features/inventory/index.ts`; lint, typecheck, test y build en verde.
- [x] **T-018 Carril 2: Caja por turno real**
  - Responsable: Agente 2 (`feat/agent-2-cash`, ruta exclusiva `src/features/cash/**`). Depende de: T-016.
  - Objetivo: Implementar `CashServiceImpl` sobre `Storage` y `AuthService` (`open_own_cash`), `fake.ts`, gastos de caja (`addExpense`), resumen real (`getSessionSummary`) y arqueo con explicación obligatoria si `differenceCents !== 0`; reemplazar prototipo `cash-screen.tsx` quitando `SAMPLE_SALES`, `cardCents` e insignia Prototipo.
  - Requisitos: RF-CAJ-01, RF-CAJ-02, RF-CAJ-03, R-08.
  - Criterios: Pruebas de dominio, servicio y UI cubren apertura única, gasto, conteo exacto y diferencia con explicación obligatoria; exportado en `src/features/cash/index.ts`.
- [x] **T-019 Carril 3: Punto de Venta (POS) real**
  - Responsable: Agente 3 (`feat/agent-3-sales`, ruta exclusiva `src/features/sales/**`). Depende de: T-016.
  - Objetivo: Implementar `SalesServiceImpl` (caja abierta obligatoria, `allocateForSale` PEPS sin vencidos, `storage.transaction` atómica con idempotencia por `sale.id`, vuelto en efectivo y QR manual), `fake.ts`, `listSales` y reemplazar `sales-screen.tsx` (2 columnas en tablet, favoritos + buscador, sin Tarjeta ni insignia Prototipo).
  - Requisitos: RF-POS-01, RF-POS-02, RF-POS-03, RF-POS-04, R-01, R-02, R-04, R-05.
  - Criterios: Prueba PEPS de 2 lotes de `REGLAS.md`, prueba de rollback ante fallo en transacción, bloqueo si no hay caja abierta; exportado en `src/features/sales/index.ts`.
- [x] **T-020 Carril 4: Gestión de Vendedores UI**
  - Responsable: Agente 4 (`feat/agent-4-sellers`, ruta exclusiva `src/features/auth/ui/SellersScreen*` y export en `src/features/auth/index.ts`). Depende de: T-016.
  - Objetivo: Implementar `SellersScreen.tsx` + pruebas para que el Dueño liste, cree (validación Zod), active y desactive vendedores consumiendo `AuthService` y `RouteGuard` (`manage_sellers`).
  - Requisitos: RF-SEG-03, RF-SEG-02.
  - Criterios: Pruebas de UI cubren creación, validación de nombre/contraseña, activar/desactivar y bloqueo al Vendedor.
- [x] **T-021 Carril 5: Respaldo y Estado del sistema**
  - Responsable: Agente 5 (`feat/agent-5-backup`, ruta exclusiva `src/features/backup/**` y `src/features/system/index.ts`). Depende de: T-016.
  - Objetivo: Implementar `BackupServiceImpl` (exporta JSON excluyendo `passwordHash`, descarga + Web Share API; importa validado con Zod y confirmación explícita en `storage.transaction`), `fake.ts`, `BackupScreen.tsx`, `BackupReminder.tsx` (máx 1 cada 24 h usando `settings`) y exportar `SystemStatus` desde `src/features/system/index.ts`.
  - Requisitos: RNF-PLA-06.
  - Criterios: Exportar e importar en BD vacía conserva los datos sin `passwordHash`; JSON inválido es rechazado con mensaje claro; no bloquea ventas ni caja.
- [x] **T-022 Carril 6: Reportes del Dueño**
  - Responsable: Agente 6 (`feat/agent-6-reports`, ruta exclusiva `src/features/reports/**`). Depende de: T-016.
  - Objetivo: Implementar `ReportsServiceImpl` (valida `auth.can('view_reports')`), `fake.ts` y `ReportsScreen.tsx` con resumen diario por turno/vendedor, ganancias/márgenes por producto y período (costo real de lote vendido), y reporte de mermas/lotes por vencer.
  - Requisitos: RF-RPT-01, RF-RPT-02, RF-RPT-04, R-07.
  - Criterios: Vendedor recibe error de permiso; cálculos en centavos exactos verificados con pruebas; exportación pública en `src/features/reports/index.ts`.
- [x] **T-023 Carril 7: Compras, Proveedores y Compras a Crédito**
  - Responsable: Agente 7 (`feat/agent-7-purchases`, ruta exclusiva `src/features/purchases/**`). Depende de: T-016.
  - Objetivo: Implementar `PurchasesServiceImpl` (valida `auth.can('manage_purchases')`), `fake.ts` y `PurchasesScreen.tsx` para directorio de proveedores, registro de compras con ingreso automático de lotes vía `InventoryService.receiveLot`, y gestión de compras a crédito con vencimientos, abonos en `supplierPayments` y saldo pendiente.
  - Requisitos: RF-COM-01, RF-COM-03, RF-COM-07, R-11.
  - Criterios: Compra crea lotes con `lotId` vinculado; abono no excede saldo pendiente; alertas de créditos vencidos/próximos; exportación en `src/features/purchases/index.ts`.

## Ola 2 — Integración final
- [ ] **T-024 Ola 2: Integración final, eliminación de prototipos y navegación por rol**
  - Responsable: Integrador. Depende de: T-017, T-018, T-019, T-020, T-021, T-022, T-023.
  - Objetivo: Integrar los carriles, eliminar prototipos, cablear los servicios reales sobre `SqliteStorage`, configurar navegación diferenciada Dueño/Vendedor, actualizar pruebas y documentación, y verificar la PWA offline en `npm run preview`.
  - Requisitos: RF-SEG-02, RF-SEG-04, RNF-PLA-01, RNF-PLA-02, RNF-PLA-05.
  - Criterios: Cero prototipos en código ni tests; `npm run lint`, `npm run typecheck`, `npm run test` y `npm run build` en verde; prueba offline manual en `npm run preview`.
  - Integración y verificaciones automáticas completadas en A5/I1. Pendiente: la prueba offline manual en dispositivo real; ver `docs/RELEASE.md` y `docs/HANDOFF.md` (RNF-PLA-01 y RNF-PLA-05).

## Migración SQLite e integración de funciones
- [x] **A1–A5 Prueba, esquema, repositorios, respaldo y conexión SQLite** · RNF-PLA-05, RNF-PLA-06
- [x] **I1 Integración SQLite con presentaciones, combos e imágenes** · RF-INV-08, RF-INV-09, RF-POS-07
- [x] **I2 Documentación posterior a la integración** · documentación de almacenamiento y contratos
- [x] **C1 Edición de lotes (`editLot`, costo y vencimiento con ajuste de compra asociada)** · RF-INV-10
- [x] **C2 Ingreso de lotes ligado al producto consultado (sin doble selección)**
- [x] **C3 Edición y eliminación de combos (`deleteCombo`, precio > 0, diálogo de confirmación)** · RF-POS-07
- [x] **C4 Compra por paquete / presentación activa y migración SQLite v4** · RF-COM-08
- [x] **I4 Integración de C1–C4 en `plan/correccion-total`** · RF-INV-10, RF-POS-07, RF-COM-08
- [ ] **I3 Prueba manual en navegador y celular (offline, Pages y revisión final antes de PR a `main`)** · RNF-PLA-01, RNF-PLA-05
