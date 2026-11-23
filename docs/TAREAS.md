# TAREAS.md

Cada tarea es una sesión. Tamaño máximo: unos 5 archivos y 150 líneas nuevas.
Estado: `[ ]` pendiente, `[x]` hecha. La rama de cada tarea es `feat/T-0XX-nombre`.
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
- [x] **T-005 Almacenamiento local con Dexie**
  - Responsable: Persona 1. Depende de: T-002b.
  - Objetivo: `src/contracts/storage.ts` con las interfaces `Repository`, `AppendOnlyRepository` y `Storage` de CONTRATOS.md, y su implementación con Dexie en `src/storage/`, con el esquema versión 1 mínimo (tabla `settings`).
  - Requisitos: RNF-PLA-05.
  - Criterios: pruebas de lectura, escritura y transacción que se deshace si falla. Se autoriza `fake-indexeddb` solo para pruebas.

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

- [x] INV-010a Pantalla de categorías

## Fase 4 — Lotes y stock

- [x] INV-011 Modelo de lote y movimientos de stock
  Responsable: Persona 1
  Dependencias: INV-001, INV-008, INV-009b-2, INV-010a
  Requisitos: RF-INV-02, RF-INV-03, RF-INV-06
  Objetivo: implementar el modelo de dominio de lotes y movimientos de stock, con reglas puras y pruebas.
  Criterios de aceptación:
  - Existe el modelo de Lote con producto, cantidad, fecha de vencimiento, costo unitario y fecha de ingreso.
  - Existe el modelo de StockMovement para ingreso, venta, merma y ajuste.
  - Los movimientos son inmutables y append-only.
  - Una venta referencia el lote del que salió el stock.
  - Una merma registra motivo y pérdida.
  - Un ajuste registra delta y motivo.
  - Las reglas de stock son funciones puras y no dependen de React ni Dexie.
  - Las validaciones usan Zod.
  - Los errores usan Result y AppError.
  - Las pruebas cubren ingreso, venta, merma, ajuste, stock insuficiente y lotes vencidos.
  - No se implementa UI, navegación, conexión con app.tsx, index.ts, fake.ts, contratos ni almacenamiento.
  - Lint, typecheck, test y build quedan en verde.

- [x] INV-012 Servicio de inventario y almacenamiento de lotes

## Fase 5 — Lotes y alertas

- [ ] INV-013 Pantalla de lotes e ingreso de mercadería
  Responsable: Persona 1
  Dependencias: INV-001, INV-008, INV-009b-2, INV-010a, INV-011, INV-012
  Requisitos: RF-INV-02, RF-INV-03, RF-INV-05, RF-INV-06
  Objetivo: implementar la pantalla para registrar ingresos de mercadería y consultar lotes y stock.
  Criterios de aceptación:
  - Existe LotForm para registrar un ingreso de mercadería.
  - Existe LotList para mostrar lotes de un producto.
  - Existe LotScreen para orquestar carga, estados y acciones.
  - El Dueño puede registrar un ingreso con producto, cantidad, vencimiento y costo unitario.
  - El Vendedor puede consultar lotes y stock.
  - El Vendedor no ve botones de ingreso, merma ni ajuste.
  - La pantalla usa InventoryService y auth por props.
  - Usa receiveLot, getStock, listExpiringLots y registerWaste del servicio.
  - Hay estados de carga, lista vacía y error.
  - Los errores usan Result y AppError.
  - Los botones miden al menos 44 px.
  - Los campos tienen etiquetas accesibles.
  - No se implementa navegación, conexión con app.tsx, index.ts, fake.ts, contratos ni almacenamiento.
  - No se implementa alertas de vencimiento.
  - Lint, typecheck, test y build quedan en verde.
