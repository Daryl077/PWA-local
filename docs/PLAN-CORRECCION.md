# PLAN-CORRECCION.md — Plan maestro para corregir y terminar la Licorería PWA

**VERSIÓN RECORTADA PARA LA ENTREGA DEL 14 DE DICIEMBRE DE 2026.** Antes de elegir una tarea, lee la sección 0.5: solo se ejecuta lo marcado `[A]` y `[B]`.

> **Para el agente que lea esto:** este archivo es tu única fuente de verdad sobre *qué hacer y en qué orden*.
> El estado de avance vive en **git** y en `docs/HANDOFF.md`, no en tu memoria. Puede que te quedes sin cuota en cualquier momento: por eso trabajas en pasos pequeños, haces commit al terminar cada uno y dejas anotado el siguiente paso exacto.
>
> Idioma: identificadores en inglés; textos de pantalla, errores, comentarios y commits en español (ver `AGENTS.md`).

---

## 0. Empieza aquí (60 segundos)

1. Lee `AGENTS.md`, luego **`docs/HANDOFF.md`** (si existe) y la sección 4 de este archivo.
2. Corre `git status` y `git log -n 10 --oneline`. La siguiente tarea es la primera de la **lista de orden de ejecución (sección 0.5)** que no esté en `[x]`. Ignora las tareas `[~] [DIFERIDA]`.
3. Haz **solo esa tarea**. Al terminar: verificación, commit, marca `[x]`, actualiza `docs/HANDOFF.md`. Pasa a la siguiente.
4. Si notas que se acaba tu cuota o tu contexto: **detente, haz commit (aunque sea `wip`) y escribe el HANDOFF.** Eso vale más que una tarea a medias.

---

## 0.5 Alcance recortado para la entrega del 14 de diciembre de 2026

Etiquetas que llevan las tareas de la sección 6:

| Etiqueta | Significado |
| --- | --- |
| `[A]` | Obligatoria para la entrega. |
| `[B]` | Solo si sobra tiempo, en el orden de la lista de abajo. |
| `[~] [DIFERIDA]` | **No se hace.** Queda como trabajo futuro y se anota en `docs/RELEASE.md`. |

Las líneas `Dep:` ya están ajustadas: ninguna tarea `[A]` ni `[B]` depende de una tarea diferida, ni una `[A]` de una `[B]`.

### Orden de ejecución (una tarea por vez, en este orden)

| Tramo | Fechas | Tareas |
| --- | --- | --- |
| 1 | dom 6 – lun 7 dic | P0-01, P0-02, P0-03, P1-01, P1-02 |
| F0 | mar 9 dic | F0 contratos y retiro de clientes (autorización expresa) |
| 5B | mar 9 – mar 10 dic | P6-23, P6-24 (presentaciones, imágenes y combos) |
| 2 | mar 8 dic | P1-03, P1-04, P1-05 |
| 3 | mié 9 dic | P1-06, P1-08 (compuerta F1), P2-01, P2-02 |
| 4 | jue 10 dic | P2-03, P2-06 (compuerta F2), P5-01, P5-03, P6-01 |
| 5 | jue 10 – vie 11 dic | P6-21; las tareas P6-08 a P6-10 quedan [DIFERIDA] por decisión de no registrar clientes |
| 6 | sáb 12 dic (opcionales `[B]`) | P1-07, P3-04, P3-05, P4-01, P4-02, P2-04, P5-06 |
| 7 | sáb 12 – dom 13 dic (cierre) | P5-07, P6-22 (compuerta F6), P7-06 (compuerta final) |

### Reglas de corte (las decide la persona, no el agente)
- **Miércoles 9, por la noche:** si P1-08 no está hecha, el crédito a clientes (P6-08 a P6-10) pasa a `[DIFERIDA]` y se documenta como limitación en `docs/RELEASE.md`.
- **Domingo 13:** congelado. No se empiezan tareas nuevas; solo correcciones, revisión humana, prueba en celular real y simulacro de restauración (Apéndice D).
- **P0-03 manda:** si la matriz de trazabilidad muestra que RF-RPT-03 ya está ✅, se salta P6-08 a P6-10. Si muestra otro Must faltante, el agente lo anota en el HANDOFF y avisa a la persona; no inventa tareas.
- **Supuestos de negocio activos** (sección 8): A-12 (respaldo/Dueño), más los que correspondan a una tarea `[B]` que se haga. Los demás quedan sin uso.

---

## 1. Reglas de oro de continuidad

| # | Regla |
| --- | --- |
| C-1 | **El estado vive en git.** Todo avance se commitea. Un cambio sin commit se pierde cuando se acaba la cuota. |
| C-2 | **Commit al terminar cada micro-paso en verde** (prueba → dominio → UI). Si el paso no está verde pero debes parar: `wip(Pn-nn): …` y descríbelo en el HANDOFF. |
| C-3 | **Una tarea por vez.** No empieces otra con la anterior a medias. |
| C-4 | **Cada tarea se puede verificar sola** con la línea "Listo cuando". Un agente nuevo NO confía en las casillas: re-ejecuta la verificación de la última tarea marcada antes de seguir. |
| C-5 | **`docs/HANDOFF.md` va en git** (no es `.handoff.md`, que está ignorado y no viaja entre máquinas). Se sobrescribe en cada checkpoint; el historial queda en git. |
| C-6 | **Cada commit lleva el trailer** `Plan-Task: Pn-nn` para poder reconstruir el avance con `git log --grep "Plan-Task"`. |
| C-7 | Haz `git push origin plan/correccion-total` después de cada commit si hay remoto. Si no hay remoto, anótalo en el HANDOFF. |
| C-8 | **Un solo agente activo a la vez** sobre la rama del plan. Para paralelizar usa `git worktree` por fase con archivos disjuntos (ver `docs/MODELOS.md`). |
| C-9 | **Revisión humana.** Tras P1-08 y P2-06 escribe en el HANDOFF, bajo el título "Para revisión humana", la lista de commits que tocan contratos, versiones de Dexie, transacciones y permisos. Sigue trabajando; la persona los revisa antes del 13 de diciembre, con un modelo de otra familia si es posible. |

### Presupuesto de cuota (muy importante con modelos gratuitos)
- Lee **solo** los archivos que la tarea lista en "Leer". No explores el repo.
- Verificación rápida (VR) al terminar cada tarea; verificación completa (VC) solo en las compuertas de fase.
- No reintentes en bucle: tras **3 intentos fallidos** del mismo error, anota el bloqueo en el HANDOFF y pasa a otra tarea independiente.
- Tareas marcadas **L** (grandes): divídelas tú en sub-pasos con su propio commit; nunca las dejes en un solo commit gigante.

**Definiciones**
- **VR** = `npx vitest run <rutas tocadas> && npm run lint && npm run typecheck`
- **VC** = `npm run lint && npm run typecheck && npm run test && npm run build`

---

## 2. Autorizaciones previas

`AGENTS.md` exige preguntar antes de ciertos cambios. **Al entregar este plan a un agente, la persona responsable autoriza explícitamente SOLO lo siguiente** (y nada más):

1. **Commits** en la rama `plan/correccion-total`. **Nunca** push a `main`, nunca `--force`, nunca reescribir historial.
2. **Cambios de contrato** (`src/contracts/` + `docs/CONTRATOS.md` + fakes, en el mismo commit) únicamente los descritos en las tareas que dicen `Contrato:`.
3. **Versiones nuevas de Dexie** (`v3`, `v4`, `v5`, `v6`…) únicamente las descritas en las tareas. **Jamás editar una versión ya publicada** (`v1`, `v2` ni las que tú crees después). Cada versión nueva lleva su prueba de migración.
4. **Cambio del formato del respaldo**: sube `version` y agrega migración desde las versiones anteriores.
5. **Ninguna dependencia nueva** (Playwright, P7-01, está diferida). Si hace falta una, preguntar.
6. **Requisitos nuevos** se registran en `docs/Requerimientos.md` cuando lo autorice la persona responsable:
   - `RF-POS-07` Combos de productos en el punto de venta.
   - `RF-INV-08` Venta por presentación.
   - `RF-INV-09` Imagen del producto.
7. Implementar solo lo marcado `[A]` y `[B]`. Todo lo demás de Should y Could está `[DIFERIDA]` por la entrega del 14 de diciembre de 2026.
8. Reglas de negocio no definidas por el dueño: usar los **supuestos de la sección 8** y dejarlos marcados como "SUPUESTO — confirmar con el dueño del negocio" en `docs/REGLAS.md`.

**Nunca, aunque parezca razonable:** desactivar lint o tests, usar `any`, usar `float` para dinero, importar archivos internos de otro módulo, usar `Date.now()` dentro de reglas de negocio, guardar claves o datos reales.

---

## 3. Reglas transversales (aplican a TODA tarea)

- **RT-1 TDD.** Primero la prueba que falla (a partir del criterio de la tarea), luego lo mínimo para que pase.
- **RT-2 Permisos en el dominio**, no solo ocultando botones. Un servicio que cambia datos verifica `auth.can(...)`.
- **RT-3 Tabla nueva ⇒ cuatro lugares en el mismo PR:** interfaz `Storage`/`Repositories`, `exportSnapshot/restoreSnapshot`, esquema Zod del respaldo (con migración) y los fakes en memoria. Más prueba de migración de Dexie. Además, la tabla nueva se declara en `AppDatabase` y se agrega a la lista fija de tablas de `StorageImpl.transaction()`; si falta ahí, las operaciones sobre ella fallan.
- **RT-4 Dinero siempre en centavos enteros**, mostrado con `src/shared/money.ts` (existe desde P5-01; antes de eso, no agregues copias nuevas).
- **RT-5 Mensajes de error:** `what / why / how` en español sencillo y con montos en `Bs 1.234,50`.
- **RT-6 Cambio de contrato = un commit propio** que toca solo `docs/CONTRATOS.md`, `src/contracts/` y fakes; el código que lo usa va en el commit siguiente.
- **RT-7 Operaciones multi-tabla** (venta, compra, cierre de caja, restauración, anulación): una sola `storage.transaction`; si algo falla no queda nada a medias. Debe existir una prueba de rollback con el `StorageImpl` real + `fake-indexeddb` (importar `fake-indexeddb/auto` **antes** que `dexie` y cerrar la BD en `afterEach`).
- **RT-8 Fechas:** las funciones de negocio reciben `today`; no leen el reloj. Zona horaria del negocio: `America/La_Paz` (UTC−4, sin horario de verano).
- **RT-9 Tamaño:** ~5 archivos y ~150 líneas nuevas por commit. Si no cabe, divide.
- **RT-10 Complejidad:** respetar la regla ESLint `complexity ≤ 10`. Si una función la supera, extrae funciones con nombre de negocio.
- **RT-11 Nada ajeno a IndexedDB dentro de `storage.transaction`.** No esperes (`await`) PBKDF2, `fetch`, temporizadores ni otras promesas que no sean de Dexie dentro de la transacción: IndexedDB la cierra sola y aparece `TransactionInactiveError`. Calcula esas cosas antes de abrirla.

### Formato de commit
```
fix(backup): la restauración reemplaza todos los datos (RNF-PLA-06)

Plan-Task: P1-03
```

---

## 4. Protocolo de sesión

### 4.1 Al empezar
```bash
git switch plan/correccion-total || git switch -c plan/correccion-total
git status --short            # ¿hay trabajo sin commit del agente anterior?
git log -n 10 --oneline
cat docs/HANDOFF.md
# siguiente tarea: la primera de la sección 0.5 que no esté en [x]
```
- Si hay cambios sin commit: léelos (`git diff`), decide si son útiles. Si pasan la VR, comitéalos; si no, `git stash` con mensaje y anótalo.
- **Re-verifica la última tarea marcada `[x]`** ejecutando su "Listo cuando". Si falla, esa tarea vuelve a `[ ]` y es lo primero que haces.

### 4.2 Durante
Por cada tarea: leer → prueba roja → implementar → VR verde → commit → marcar `[x]` en este archivo (en el mismo commit) → actualizar `docs/HANDOFF.md` → siguiente.

### 4.3 Al terminar la sesión o ante cuota baja
1. `git add -A && git commit -m "wip(Pn-nn): <qué quedó>" -m "Plan-Task: Pn-nn"` (si no está verde, dilo en el mensaje).
2. Reescribe `docs/HANDOFF.md` con la plantilla del Apéndice A, **con el comando exacto** que falló o la prueba que sigue.
3. `git push` si hay remoto.
4. Termina tu respuesta con el "Siguiente paso exacto" para que la persona lo copie al agente nuevo.

### 4.4 Bloqueos
Registra en el HANDOFF → "Bloqueos": tarea, comando exacto, error exacto, lo que ya intentaste (máx. 3 intentos). Pasa a una tarea independiente. **No** debilites una prueba ni una regla para "desbloquear".

### 4.5 Cuándo detenerte y preguntar a la persona
Solo si: (a) hace falta una dependencia no autorizada, (b) una tarea contradice `docs/REGLAS.md` o `docs/Requerimientos.md`, (c) se necesita un secreto o un dato real, (d) hay pérdida de datos irreversible en una migración que no puedas probar.

---

## 5. Mapa de fases

| Fase | Objetivo | Depende de | Compuerta |
| --- | --- | --- | --- |
| **F0** | Línea base, instalación del plan, trazabilidad | — | P0-04 |
| **F1** | Críticos de datos: reloj, restauración, acceso, compras atómicas | F0 | P1-08 |
| **F2** | Permisos en el dominio y gestión de cuentas | F1 | P2-06 |
| **F3** | Concurrencia, índices y rendimiento medido | F1 | P3-07 |
| **F4** | Respaldo robusto | F1 | P4-05 |
| **F5** | Saneamiento: dinero/fechas compartidos, residuos, CI, docs | F1 | P5-07 |
| **F6** | Funcionalidad pendiente (Must → Should → Could) | F2, F3, F5 | P6-22 |
| **F7** | Calidad final: e2e, PWA offline, accesibilidad, release | F6 | P7-06 |

> Para la entrega del 14 de diciembre solo se ejecuta lo marcado `[A]` y `[B]` (sección 0.5). Las compuertas F3, F4 y F7 completas quedan diferidas.

F3, F4 y F5 son independientes entre sí tras F1 (pueden ir en paralelo con worktrees). F6 necesita `src/shared/money.ts` (P5-01) y los índices (P3-02).

---

## 6. Tareas

Leyenda: **S** ≤5 archivos · **M** ~5–8 · **L** dividir en sub-pasos. `Dep:` dependencias. `Leer:` archivos permitidos para orientarte.

---

### FASE 0 — Línea base

- [x] [A] **F0 Contratos nuevos y retiro de clientes** · L · Dep: P1-08, P2-06 · Req: RF-INV-08, RF-INV-09, RF-POS-07
  - Hacer: quitar clientes y crédito de venta; añadir contratos de presentación, combo, imagen JPEG y línea de venta discriminada; actualizar instantáneas y respaldo v3. Dexie conserva las tablas heredadas de clientes y agrega v4 solo para presentations, combos y productImages. El cambio a SQLite corresponde a otra rama.
  - Listo cuando: migración v3→v4 y compatibilidad de respaldo probadas; lint, typecheck, test y build en verde.


- [x] [A] **P0-01 Línea base verificada** · S · Dep: —
  - Hacer: `git switch -c plan/correccion-total`; `node -v` (≥22.12); `npm ci`; ejecutar **VC**. Anotar en el HANDOFF qué pasa y qué no. La revisión previa no pudo ejecutar nada, así que puede haber rojos no detectados.
  - Si algo falla: arreglar lo mínimo en commits separados `fix(base): …` (sin mezclar con otras tareas).
  - Listo cuando: VC en verde, o cada fallo restante documentado con causa y comando.

- [x] [A] **P0-02 Instalar el plan y el HANDOFF** · S · Dep: P0-01
  - Hacer: copiar este archivo a `docs/PLAN-CORRECCION.md` (si no está); crear `docs/HANDOFF.md` con la plantilla del Apéndice A; agregar a `AGENTS.md` una sección breve "Plan de corrección" (5 líneas: dónde está el plan, que solo se ejecuta lo marcado `[A]`/`[B]` (sección 0.5), que la rama del plan actúa como Integrador, que `docs/HANDOFF.md` va en git, que los commits están autorizados en esa rama). No tocar otras reglas.
  - Listo cuando: ambos archivos existen y `npm run test -- scripts/context-pack.test.mjs` sigue verde (la prueba exige encabezados fijos en `AGENTS.md`).

- [x] [A] **P0-03 Matriz de trazabilidad de requisitos** · M · Dep: P0-01 · Leer: `docs/Requerimientos.md`, `docs/REGLAS.md`, listado `src/features/**`
  - Hacer: crear `docs/TRAZABILIDAD.md` con una fila por cada RF/RNF: `ID | Prioridad | Estado (✅ hecho / 🟡 parcial / ❌ falta) | Código | Prueba | Notas`. Solo lectura y búsqueda; no cambies código. Marca ✅ únicamente si existe código **y** una prueba que lo ejercita.
  - Importante: confirma o corrige lo que este plan da por pendiente (por ejemplo: ¿hay alerta de stock mínimo?, ¿existe relevo de turno?, ¿conteo cíclico?). Si algo contradice la fase 6, anótalo en el HANDOFF y ajusta esa tarea.
  - Listo cuando: todas las filas de `Requerimientos.md` están en la matriz. **Esta matriz decide si P6-08 a P6-10 se hacen** (ver 0.5).

- [~] [DIFERIDA] **P0-04 Herramienta `plan:status`** · S · Dep: P0-02
  - Hacer: `scripts/plan-status.mjs` (Node sin dependencias) que lea `docs/PLAN-CORRECCION.md`, cuente `[x]`/`[ ]` por fase, imprima la **siguiente tarea disponible** (primera `- [ ] **Pn-nn` con todas sus `Dep:` en `[x]`), la rama y el último commit. Script `npm run plan:status`. Prueba `scripts/plan-status.test.mjs` con un texto de ejemplo.
  - Listo cuando: la prueba pasa y el comando imprime `P0-…` o la tarea correcta.

---

### FASE 1 — Críticos de datos

- [x] [A] **P1-01 El reloj deja de congelarse** · M · Dep: P0-01 · Req: R-02, RF-INV-04
  - Problema: `createAppServices` calcula `today` una sola vez; una PWA abierta varios días sigue vendiendo lotes ya vencidos y muestra alertas con fecha vieja.
  - Leer: `src/app/services.ts`, `src/app/types.ts`, `src/app-root.tsx`, `src/app/routes.tsx`, `src/features/sales/ui/sales-screen.tsx`, `src/shared/dates.ts`.
  - Hacer: crear `src/shared/use-today.ts` (hook que devuelve la fecha de La Paz y se actualiza a medianoche de La Paz [04:00 UTC] y en `visibilitychange`/`focus`). `AppServices.today` pasa a `getToday: () => IsoDate`. Las rutas usan el hook. `SalesScreen` calcula la fecha **en el momento de cobrar**, no con una prop congelada (la prop queda opcional solo para pruebas).
  - Listo cuando: prueba con timers falsos que cruza la medianoche de La Paz: un lote que vence el día D se vende a las 23:59 de D y se rechaza con `INSUFFICIENT_STOCK` a las 00:01 de D+1, **sin recargar**. VR verde.
  - Commit: `fix(app): la fecha de hoy se calcula al operar y cambia a medianoche (R-02)`

- [x] [A] **P1-02 Contrato C-1: instantáneas del almacenamiento** · M · Dep: P0-01
  - Contrato: en `Storage` agregar `exportSnapshot(): Promise<StorageSnapshot>` (lectura consistente de todas las tablas en **una** transacción de lectura) y `restoreSnapshot(snapshot): Promise<void>` (en **una** transacción: borrar todas las tablas y cargar el contenido; todo o nada). `StorageSnapshot` = un arreglo por cada tabla de `Repositories`. Este método es el **único** lugar permitido para vaciar tablas append-only; documentarlo en `docs/CONTRATOS.md`.
  - Leer: `src/contracts/storage.ts`, `src/storage/storage.ts`, `src/storage/storage.test.ts`, `src/features/*/testing/memory-storage.ts`.
  - Hacer: commit 1 = contrato + docs + fakes; commit 2 = implementación Dexie (`clear()` + `bulkPut/bulkAdd` dentro de `this.db.transaction('rw', todas, …)`).
  - Listo cuando (en `storage.test.ts`): ida y vuelta conserva todo; restaurar **elimina** datos que no estaban en la instantánea (también en tablas append-only); si la restauración falla a mitad (p. ej. id duplicado), los datos anteriores quedan intactos.
  - Commit: `feat(storage): instantáneas atómicas de exportación y restauración (RNF-PLA-06)`

- [x] [A] **P1-03 La restauración reemplaza de verdad** · M · Dep: P1-02 · Leer: `src/features/backup/domain/backup-service.ts`, `backup-service.test.ts`, `fake.ts`
  - Problema: hoy las tablas append-only (`stockMovements`, `sales`, `cashExpenses`, `supplierPayments`) solo reciben lo que falta; al restaurar un respaldo viejo sobreviven movimientos nuevos y el stock queda incoherente.
  - Hacer: `exportBackup` usa `exportSnapshot()`; `importBackup` usa `restoreSnapshot()`. Eliminar `addMissing`/`clearRepository`/`replaceRepositoryTables`.
  - Listo cuando: prueba "dispositivo con ventas posteriores al respaldo → importar → esas ventas desaparecen y el stock de cada lote coincide con la suma de movimientos del respaldo". VR verde.

- [x] [A] **P1-04 Credenciales al importar (el Dueño no queda fuera)** · M · Dep: P1-03
  - Problema (verificado): tras importar, todos los usuarios quedan con `passwordHash: ''`; `verifyPassword(…, '')` siempre es `false`, y `hasOwner()` es verdadero, así que nadie puede entrar ni crear otro Dueño.
  - Leer: `backup-service.ts`, `src/app/services.ts`, `src/features/auth/domain/auth-service.ts`, `src/features/auth/ui/LoginScreen.tsx`.
  - Hacer: `BackupServiceImpl(storage, auth)`; verifica `auth.can('make_backup')` en **exportar e importar** (reemplaza el `it.todo` de `services.test.ts`). Al importar, tomar al usuario actual (`auth.currentUser()`):
    1. Si el respaldo trae un usuario con el **mismo nombre normalizado**, ese registro conserva su `id/role/active` del respaldo pero recibe el `passwordHash` actual del importador.
    2. Si no hay coincidencia, el importador se conserva tal cual (con su hash) y los usuarios del respaldo se restauran sin contraseña.
    3. Todos los demás usuarios quedan con hash vacío.
    4. Al terminar: `auth.logout()` y volver a la pantalla de ingreso con el mensaje "Respaldo restaurado. Entra con tu contraseña actual. N usuarios deben recibir una contraseña nueva del Dueño."
  - Login con cuenta sin contraseña: error específico "Esta cuenta necesita que el Dueño restablezca su contraseña."
  - Listo cuando: prueba de extremo a extremo con `StorageImpl`: dispositivo nuevo (Dueño con otro `id`) importa respaldo viejo → el Dueño entra con su contraseña actual; sus ventas/sesiones del respaldo apuntan a un `sellerId` que existe; un Vendedor del respaldo no puede entrar hasta que se le restablezca (P2-03).

- [x] [A] **P1-05 Red de seguridad: recuperar acceso** · M · Dep: P1-04 · Leer: `src/app-root.tsx`, `src/features/auth/domain/first-run.ts`, `src/features/auth/ui/FirstRunGate.tsx`, `password.ts`
  - Hacer: exportar `isValidPasswordHash(text)` desde `password.ts`; `needsOwnerRecovery(users)` = no existe ningún Dueño **activo** con hash válido. Si es verdadero, `AppRoot` muestra `RecoverAccessScreen` (nueva contraseña con Zod, mínimo 8) **antes** del login. Solo es alcanzable en ese estado, que ya es inutilizable, así que no abre una puerta nueva.
  - Listo cuando: prueba que parte de la BD en el estado roto (Dueño con `passwordHash: ''`), muestra la recuperación, fija contraseña y permite iniciar sesión. Con un Dueño sano, la pantalla **no** aparece.

- [x] [A] **P1-06 Compra atómica** · L · Dep: P0-01 · Req: RF-COM-03, RF-COM-07, R-11
  - Problema: cada línea llama a `inventory.receiveLot` (transacción propia) y la compra se guarda aparte. Si falla la línea 3, las líneas 1–2 ya sumaron stock sin compra; al reenviar, el stock se duplica.
  - Leer: `src/features/purchases/domain/purchases-service.ts` y su test, `src/features/purchases/testing/memory-storage.ts`, `src/shared/dates.ts`.
  - Hacer (en commits separados):
    1. `isRealIsoDate(text)` en `src/shared/dates.ts` (calendario real) con prueba; validar **todas** las líneas (cantidad, costo, fecha real, vencimiento ya pasado sin `acceptExpired`, `dueDate` real) **antes** de escribir nada.
    2. `registerPurchase` ejecuta lotes + compra + abono inicial dentro de **una** `storage.transaction`. Si cualquier paso devuelve `{ ok: false }`, lanzar un error interno que lleve el `Result` para provocar rollback y devolverlo fuera de la transacción.
    3. Si `testing/memory-storage.ts` no hace rollback al lanzar, hacer que lo haga.
  - Listo cuando (con `StorageImpl` real): compra de 3 líneas donde la 3.ª está vencida sin aceptar → **cero** lotes, movimientos y compras; compra válida persiste todo; el abono inicial queda en `supplierPayments`.

- [x] [B] **P1-07 Idempotencia de compras y abonos** · M · Dep: P1-06
  - Contrato C-2: `NewPurchase.id?: Id` y `registerSupplierPayment({ id?: Id, … })`. Si el `id` ya existe, devolver el existente sin duplicar.
  - Hacer: la UI (`PurchaseModal`, `PaymentModal`) genera el `id` al abrir y lo conserva en reintentos; botón deshabilitado mientras guarda. La validación de saldo pendiente de un abono se hace **dentro** de la transacción.
  - Listo cuando: doble envío ⇒ una compra y un solo juego de lotes; dos abonos simultáneos que juntos superan el saldo ⇒ solo uno se acepta.

- [x] [A] **P1-08 COMPUERTA F1** · S · Dep: P1-01…P1-06 (P1-07 es `[B]`)
  - Hacer: **VC**; actualizar `MEMORY.md` (≤50 líneas) y marcar en `docs/TAREAS.md` solo lo que sea verdad (conservar el formato `**T-009 …**`); commit y `git tag plan-f1-done`.
  - Listo cuando: VC verde y HANDOFF actualizado.

---

### FASE 2 — Permisos y cuentas

- [x] [A] **P2-01 Ventas validan permisos y datos** · M · Dep: P1-08 · Req: RF-SEG-02, RF-POS-01
  - Leer: `src/features/sales/domain/sales-service.ts` y test, `src/app/services.ts`, `src/app/services.test.ts`.
  - Hacer: `SalesServiceImpl(storage, inventory, cash, auth, options)`. En `registerSale`: exigir `auth.can('sell')` y `sellerId === auth.currentUser().id`; rechazar productos inexistentes **o inactivos**; **fusionar líneas del mismo producto** antes de asignar lotes (evita sobreventa del mismo lote); tope de cantidad por línea (10 000). Eliminar el `it.todo` correspondiente.
  - Listo cuando: pruebas: vendedor A no vende como B; sesión bloqueada no vende; producto inactivo rechazado; dos líneas del mismo producto con stock para una sola ⇒ `INSUFFICIENT_STOCK`.

- [x] [A] **P2-02 Los costos no salen del servicio para el Vendedor** · M · Dep: P1-08
  - Contrato C-5: `listProducts()` y `listLots()` devuelven `ProductView`/`LotView` con `costCents`/`unitCostCents: Cents | null` (`null` si el usuario no tiene `view_costs`). `listExpiringLots` deja de confiar en `viewerRole`: el rol sale de `auth` (el parámetro queda ignorado y marcado `@deprecated`).
  - Leer: `src/contracts/services.ts`, `inventory-service.ts`, `inventory-catalog-service.ts`, `ProductList.tsx`, `LotList.tsx`, `ExpirationAlerts.tsx`.
  - Listo cuando: prueba con Vendedor: ninguna respuesta de `listProducts`, `listLots` ni `listExpiringLots` contiene un costo numérico; el Dueño sí los ve; la UI sigue funcionando para ambos.

- [x] [A] **P2-03 Restablecer y cambiar contraseñas** · M · Dep: P1-08 · Req: RF-SEG-06 (nuevo)
  - Contrato C-4: `AuthService.resetSellerPassword(id, newPassword)` (solo Dueño), `changeOwnPassword(current, next)`; nuevo `Action` `change_own_password` (Dueño y Vendedor).
  - Hacer: botón "Restablecer contraseña" en `SellersScreen`; botón "Mi cuenta" en el encabezado con formulario para cambiar la propia contraseña (Zod, mínimo 8, distinta de la actual). Un Vendedor restaurado con hash vacío vuelve a ser utilizable tras el reinicio.
  - Listo cuando: pruebas: solo el Dueño restablece; la contraseña anterior deja de servir; un Vendedor no puede restablecer a otro; cuenta con hash vacío puede entrar tras restablecer.

- [x] [B] **P2-04 Bloqueo por inactividad (sin perder el ticket)** · M · Dep: P2-03 · Req: RF-SEG-07 (nuevo), RNF-PLA-09
  - Problema añadido: hoy, al bloquear, `AppRoot` desmonta `App` y **se pierde el ticket en curso**.
  - Hacer: `AppRoot` mantiene `App` montada pero oculta e inerte (`hidden` + `inert`) mientras está bloqueada. Temporizador de inactividad (eventos de puntero/teclado) que llama a `auth.lock()`; setting `autoLockMinutes` (por defecto 5; 0 = desactivado) editable por el Dueño en una sección "Seguridad" de la ruta de respaldo.
  - Listo cuando: pruebas con timers falsos: tras N minutos sin actividad aparece el bloqueo; al desbloquear, el ticket sigue como estaba; la actividad reinicia el contador.

- [~] [DIFERIDA] **P2-05 Frenar fuerza bruta e igualar tiempos** · S · Dep: P2-03
  - Hacer: en `AuthServiceImpl` (memoria): tras 5 fallos seguidos de `login`/`unlock`, espera creciente (30 s, 1 min, 5 min…) con mensaje claro; si el usuario no existe o está inactivo, ejecutar igualmente una verificación PBKDF2 ficticia para igualar tiempos.
  - Listo cuando: pruebas (con reloj inyectable) del bloqueo temporal y de que un login correcto reinicia el contador.

- [x] [A] **P2-06 COMPUERTA F2** · S · Dep: P2-01…P2-03
  - Hacer: **VC**; prueba manual: Vendedor no ve costos ni reportes, ni por UI ni por servicio; actualizar `MEMORY.md`; commit y `git tag plan-f2-done`.

---

### FASE 3 — Concurrencia y rendimiento (medir primero)

- [~] [DIFERIDA] **P3-01 Banco de pruebas de rendimiento** · M · Dep: P1-08 · Req: RNF-PLA-04, RNF-PLA-07
  - Hacer: `scripts/bench/` (o `src/**/bench.test.ts` excluida del `npm test` normal) que, con `StorageImpl` + `fake-indexeddb`, siembra 2 000 productos, ~6 000 lotes, 150 000 movimientos y 50 000 ventas, y mide: `registerSale` (1 y 5 líneas), `getSessionSummary`, `getDailyShiftSummary`, `getProductProfits`, `listExpiringLots`. Script `npm run bench`. Guardar números "antes" en `docs/RENDIMIENTO.md`.
  - Listo cuando: `npm run bench` imprime una tabla reproducible y `docs/RENDIMIENTO.md` tiene la columna "antes".

- [~] [DIFERIDA] **P3-02 Contrato C-3 + Dexie v3 con índices** · L · Dep: P3-01
  - Contrato C-3: en `Repository` y `AppendOnlyRepository` agregar `get(id)` (en el append-only no existía), `listBy(field, value)` y `listBetween(field, from, to)` (rango inclusivo, para fechas ISO).
  - Dexie: si se retoma antes del cambio a SQLite, usar una versión posterior a v4; no editar v1–v4. La tarea queda diferida mientras SQLite sea la decisión vigente. Tablas que cambian:
    `products: 'id, categoryId'`, `lots: 'id, productId'`, `stockMovements: 'id, lotId, productId, occurredAt'`, `sales: 'id, cashSessionId, createdAt'`, `cashSessions: 'id, sellerId'`, `cashExpenses: 'id, cashSessionId'`, `purchases: 'id, supplierId'`, `supplierPayments: 'id, purchaseId'`.
  - Hacer (commits separados): contrato + fakes (filtran en memoria) → implementación Dexie (`where(field).equals(value)` / `between`) → prueba de migración.
  - Listo cuando: prueba abre una BD creada con solo `version(2)` y datos, la abre con `StorageImpl` y comprueba que los datos siguen y que `listBy('lotId', …)` devuelve lo correcto.

- [~] [DIFERIDA] **P3-03 Servicios usan acceso indexado** · M · Dep: P3-02
  - Hacer: ventas: `findSale` → `sales.get(id)`; inventario: `allocateForSale`/`getStock` leen lotes por `productId` y movimientos por `lotId`; caja: `getSessionSummary` y `listExpenses` por `cashSessionId`; `getOpenSession` por `sellerId`. `listExpiringLots` agrupa movimientos por lote en **una** pasada.
  - Listo cuando: toda la suite de dominio sigue verde y `npm run bench` muestra mejora; anotar en `docs/RENDIMIENTO.md`.

- [x] [B] **P3-04 Venta atómica de verdad** · M · Dep: P1-08 (los índices, P3-03, están diferidos; usa las lecturas actuales) · Req: RNF-PLA-04
  - Problema: la asignación PEPS se calcula fuera de la transacción que guarda la venta.
  - Hacer: `registerSale` ejecuta **dentro de una sola** `storage.transaction`: buscar duplicado → comprobar caja abierta → asignar lotes → guardar movimientos y venta. Cualquier `{ ok: false }` provoca rollback (ver RT-7).
  - Listo cuando: (a) dos `registerSale` en paralelo sobre stock para una sola ⇒ exactamente una tiene éxito; (b) el mismo `id` dos veces ⇒ una venta; (c) si falla el guardado del movimiento, no queda la venta.

- [x] [B] **P3-05 Caja atómica** · M · Dep: P3-04 · Req: R-08
  - Hacer: `openSession` comprueba y crea dentro de una transacción (dos aperturas simultáneas ⇒ una sola); `closeSession` calcula el resumen y guarda el cierre en la misma transacción; `registerSale` (P3-04) comprueba dentro de la transacción que la sesión sigue abierta. Además: en el servicio, `explanation` se **recorta** antes de decidir si falta (hoy `"   "` cuenta como explicación) y el mensaje de diferencia usa `Bs`, no "centavos".
  - Listo cuando: pruebas para apertura doble, cierre concurrente con una venta, explicación de solo espacios rechazada.

- [~] [DIFERIDA] **P3-06 Reportes por rango/índice** · M · Dep: P3-03
  - Hacer: `getDailyShiftSummary`, `getProductProfits` y `getWasteAndExpiryReport` usan `listBetween`/`listBy` en vez de listar todo. Mantener los cálculos en centavos enteros.
  - Listo cuando: las pruebas existentes de reportes siguen verdes y el bench mejora.

- [~] [DIFERIDA] **P3-07 COMPUERTA F3** · S · Dep: P3-01…P3-06
  - Hacer: **VC**; completar `docs/RENDIMIENTO.md` ("antes/después" y veredicto frente a RNF-PLA-04 y RNF-PLA-07); si no se cumple el objetivo, abrir una nota en el HANDOFF con la medición y la propuesta; commit y `git tag plan-f3-done`.

---

### FASE 4 — Respaldo robusto

- [x] [B] **P4-01 Esquema de respaldo estricto** · M · Dep: P1-08 · Leer: `backup-schema.ts`, `src/contracts/entities.ts`
  - Hacer: `.int()` y `.nonnegative()` en todo el dinero y cantidades; `expiryDate` con fecha real; `version` literal soportada y tabla de migraciones `v1 → actual`; `validateBackupIntegrity(data)`: ids únicos, cada movimiento/venta/compra referencia lotes, productos y sesiones existentes, a lo sumo un Dueño activo, totales de ventas = suma de líneas, tope de tamaño (p. ej. 50 MB) antes de parsear.
  - Listo cuando: pruebas con archivos adulterados (centavos fraccionarios, precio negativo, referencia rota, versión desconocida, JSON gigante) ⇒ rechazo con mensaje `what/why/how`.

- [x] [B] **P4-02 Copia previa automática y confirmación propia** · M · Dep: P4-01
  - Hacer: antes de reemplazar, `BackupScreen` exporta automáticamente la copia del estado actual (descarga o compartir) y solo continúa si el usuario la guardó o confirma que no la necesita. Reemplazar `window.confirm` por un diálogo accesible propio que muestre fecha del respaldo, y conteos de productos/ventas/usuarios de lo que se va a restaurar vs. lo que se perderá. (También usarlo en `ProductScreen` en lugar de `window.confirm`.)
  - Listo cuando: pruebas de UI: sin confirmar no se importa; la copia previa se genera antes de importar.

- [~] [DIFERIDA] **P4-03 "Último respaldo" real** · M · Dep: P4-01 · Req: RNF-PLA-06
  - Hacer: setting `lastBackupAt` (solo cuando se exporta de verdad) separado de `backup-last-reminder`. Indicador "Último respaldo: hace N días" visible al Dueño; el Vendedor ve un aviso discreto si pasaron más de 3 días ("Avisa al Dueño que haga el respaldo"). El recordatorio usa compartir primero (`navigator.share` con `canShare({ files })`) y cae a descarga; **cancelar** el diálogo de compartir (`AbortError`) no dispara descarga ni marca éxito; `URL.revokeObjectURL` se difiere ~1 s.
  - Listo cuando: pruebas: exportar actualiza `lastBackupAt`; descartar el recordatorio no; cancelar compartir no descarga.

- [~] [DIFERIDA] **P4-04 Nombre de archivo y exportación consistente** · S · Dep: P4-03
  - Hacer: `respaldo-licoreria-AAAA-MM-DD.json` (fecha de La Paz); la exportación usa `exportSnapshot()` (una sola lectura consistente). Un solo helper compartido de descarga (hoy hay dos copias).
  - Listo cuando: prueba del nombre y de que no hay duplicado de `downloadBackup`.

- [~] [DIFERIDA] **P4-05 COMPUERTA F4 + simulacro de restauración** · S · Dep: P4-01…P4-04
  - Hacer: **VC**; escribir `docs/RESPALDO.md` (cómo respaldar, cómo restaurar en un teléfono nuevo, qué pasa con las contraseñas, simulacro paso a paso); commit y `git tag plan-f4-done`.
  - Paso humano pendiente: ejecutar el simulacro en un teléfono real (Apéndice D).

---

### FASE 5 — Saneamiento

- [x] [A] **P5-01 Dinero compartido** · M · Dep: P1-08 · Req: RNF-PLA-02
  - Hacer: `src/shared/money.ts` con `formatCents` (formato `Bs 1.234,50`; negativos siempre `-Bs 50,00`) y `parseBsToCents` (acepta coma o punto, ignora espacios, **rechaza** más de 2 decimales y todo lo que no sea entero seguro, tope razonable). Reemplazar **las 7 copias** de `formatCents` (cash-screen, sales/money, purchases/format, LotList, ProductList, ExpirationAlerts, ReportsScreen) y las 3 de `parseBsToCents`; los mensajes con `toFixed(2)` de `purchases-service.ts` usan `formatCents`. Verificar que `scripts/eslint-feature-boundaries.mjs` permite importar `src/shared/`.
  - Listo cuando: pruebas de `money.ts` (incluye negativos, "1.234,50" rechazado/aceptado según regla documentada, desborde) y `grep -rn "new Intl.NumberFormat('es-BO'" src` solo aparece en `src/shared/`.

- [~] [DIFERIDA] **P5-02 Fechas compartidas** · S · Dep: P5-01
  - Hacer: a `src/shared/dates.ts` agregar `daysBetween`, `addDays` y `dateInLaPaz`; reemplazar las copias (inventory, reports, purchases/credit-alerts, demo-seed). En `reports-service.ts` importar `UserInfo` y `Lot` desde `contracts` en vez de redeclararlos.
  - Listo cuando: `grep -rn "function daysBetween" src` devuelve una sola definición y las pruebas siguen verdes.

- [x] [A] **P5-03 Eliminar código residual** · S · Dep: P1-08
  - Hacer: borrar `src/features/cash/domain/cash-summary.ts` (+test; contradice R-05 con `cardCents` y R-08 al ignorar gastos), `src/app/demo-seed.ts`, `src/app/InventoryRoute.tsx`, `src/app/PrototypeScreen.tsx`; quitar de `src/app.test.tsx` las expectativas de "Prototipo"; limpiar `it.todo` ya resueltos.
  - Listo cuando: `grep -rn "Prototipo\|cardCents\|demo-seed" src` no devuelve nada y VR verde.

- [~] [DIFERIDA] **P5-04 Gobierno de skills** · S · Dep: P0-02
  - Problema: `AGENTS.md` permite 3 skills, `docs/MODELOS.md` menciona otras, y `.agents/skills/` trae 8 (24 MB; `archify` pesa 18 MB; incluye `find-skills`, que `MODELOS.md` dice evitar).
  - Hacer: decidir y escribir **una** lista oficial en `AGENTS.md` y `MODELOS.md` (propuesta: `using-superpowers`, `impeccable`, `ui-ux-pro-max`, `ponytail`). Para el resto: `git rm --cached` + entrada en `.gitignore` (los archivos locales no se borran; se pueden reinstalar desde `skills-lock.json`). No ejecutar scripts de skills de terceros.
  - Listo cuando: las tres fuentes dicen lo mismo y el repo pesa mucho menos.

- [~] [DIFERIDA] **P5-05 CI más estricta** · S · Dep: P0-01
  - Hacer: agregar `npm run format:check`; `npm audit --omit=dev --audit-level=high`; fijar las acciones por SHA con comentario de versión (si no puedes verificar el SHA sin red, deja la etiqueta y anótalo en el HANDOFF); añadir caché de Playwright cuando exista P7-01.
  - Listo cuando: el workflow es válido (`yaml` correcto) y VC sigue verde.

- [x] [B] **P5-06 Despliegue y `base`** · S · Dep: P0-01
  - Hacer: decidir y documentar el destino (HTTPS obligatorio para instalar en celulares). Si irá en un subdirectorio, definir `base` en `vite.config.ts` y usar rutas relativas en `index.html` (`apple-touch-icon`) y en el manifest.
  - Listo cuando: `npm run build && npm run preview` carga con el `base` elegido y el manifest resuelve sus íconos.

- [x] [A] **P5-07 Documentación al día** · M · Dep: P5-01, P5-03
  - Hacer: `README.md` completo (qué es, requisitos, comandos, instalar en Android/iPhone, respaldo, límites de seguridad local, despliegue); `MEMORY.md` compactado (≤50 líneas, estado real); `docs/TAREAS.md` con T-017…T-024 marcadas según la realidad (conservar formato `**T-0XX …**`); (omitir `docs/MODELOS.md`: P5-04 está diferida).
  - Listo cuando: `scripts/context-pack.test.mjs` verde y VC verde. **COMPUERTA F5:** commit y `git tag plan-f5-done`.

---

### FASE 6 — Funcionalidad pendiente

> **Para la entrega del 14 se hacen las tareas [A] vigentes y P6-21/P6-22; las tareas de clientes están diferidas**; el resto de la fase está `[DIFERIDA]`. Las tareas P6-08 a P6-10 están diferidas: no se registran clientes. El crédito con proveedores (RF-COM-07) permanece vigente.

- [x] [A] **P6-01 Registrar supuestos de negocio** · S · Dep: P1-08
  - Hacer: copiar a `docs/REGLAS.md` solo los supuestos de la sección 8 que se vayan a implementar (A-12 seguro) como "Supuestos adoptados (confirmar con el dueño del negocio)" y numerar las reglas nuevas (R-12…). Crear `docs/REQUISITOS-AÑADIDOS.md` con los requisitos nuevos que se vayan a implementar (sección 2, punto 6). **No se edita `docs/Requerimientos.md`.**
  - Listo cuando: ambos archivos actualizados y `git diff` solo agrega texto.

- [~] [DIFERIDA] **P6-02 Stock visible en el POS y alerta de stock mínimo** · M · Dep: P3-03, P6-01 · Req: RF-INV-01, RF-POS-02
  - Contrato C-6: `InventoryService.listStockSummary(today): Promise<Array<{ productId; stock; minStock; belowMin: boolean }>>` en **una** pasada.
  - Hacer: cada tarjeta del POS muestra "Quedan N"; no permite agregar más que el stock; sin stock aparece deshabilitada con motivo. En Inventario, lista de productos bajo el mínimo.
  - Listo cuando: pruebas de UI (no se puede superar el stock; el Vendedor ve cantidades pero no costos).

- [~] [DIFERIDA] **P6-03 Bitácora: infraestructura y pantalla** · M · Dep: P3-02, P6-01 · Req: RF-SEG-05
  - Contrato C-7: entidad `AuditEntry { id, at, userId: Id | null, action, detail }`; tabla append-only `auditLog` (siguiente versión Dexie libre, RT-3); `AuditService.record(entry)`; `Action` nuevo `view_audit` (solo Dueño).
  - Hacer: pantalla "Bitácora" (Dueño) con filtro por fecha y tipo.
  - Listo cuando: pruebas de servicio y de permisos; la tabla entra en respaldo/restauración.

- [~] [DIFERIDA] **P6-04 Bitácora: registrar eventos sensibles** · M · Dep: P6-03 · Eventos (supuesto A-11)
  - Hacer: registrar en `auth` (ingreso correcto/fallido, alta/baja/restablecimiento de usuarios, cambio de contraseña), `inventory` (ajustes, mermas, cambios de precio/costo), `backup` (exportar/importar), `cash` (cierre con diferencia). Un fallo al registrar **nunca** debe romper la operación principal.
  - Listo cuando: una prueba por categoría de evento.

- [~] [DIFERIDA] **P6-05 Anulación de ventas: dominio** · L · Dep: P3-04, P6-03 · Req: trabajo futuro de anulación de ventas
  - Contrato C-8: entidad `SaleVoid { id, saleId, reason, userId, voidedAt }`; tabla append-only `saleVoids` (siguiente versión del almacenamiento elegida por quien implemente); `SalesService.voidSale({ id?, saleId, reason, userId })`; `Action` `void_sale` (solo Dueño).
  - Hacer: en **una** transacción: crear `SaleVoid` y, por cada línea de la venta, un movimiento `adjustment` positivo en el mismo lote con motivo "Anulación de venta <id>". Idempotente (anular dos veces = una). Solo ventas de **sesión abierta** (supuesto A-2). Motivo obligatorio (≥3 caracteres).
  - Listo cuando: pruebas: el stock vuelve exacto por lote; segunda anulación no duplica; Vendedor rechazado; sesión cerrada rechazada; rollback si falla.

- [~] [DIFERIDA] **P6-06 Anulación: caja y reportes la respetan** · M · Dep: P6-05
  - Hacer: `getSessionSummary`, `listSales` (campo `voided`), reportes de turno y de ganancias excluyen las ventas anuladas. El efectivo esperado baja por la venta anulada en efectivo.
  - Listo cuando: prueba numérica con el ejemplo de R-08 más una anulación.

- [~] [DIFERIDA] **P6-07 Anulación: pantalla** · M · Dep: P6-06
  - Hacer: "Ventas del turno" (Vendedor ve las suyas; Dueño ve todas) con botón "Anular" solo para el Dueño y diálogo con motivo. Al anular se muestra el stock restituido.
  - Listo cuando: pruebas de UI por rol.

- [~] [DIFERIDA] [A] **P6-08 Clientes y crédito: contrato y dominio** · L · Dep: P6-01, P2-01 · Req: RF-RPT-03 (Must), R-10
  - Contrato C-9: `Customer { id, name, phone, creditLimitCents, creditDays, active }`; `Payment` agrega `{ type: 'credit'; customerId; dueDate }`; `CustomerPayment { id, customerId, saleId?, amountCents, method: 'cash' | 'qr', paidAt, userId }` (append-only); tablas en Dexie **`version(3)`** (la primera libre, porque P3-02 está diferida; también agregarlas a la lista de `StorageImpl.transaction()`); `CustomersService` (Dueño crea/edita; Vendedor solo consulta nombre y disponible).
  - Hacer: `registerSale` acepta pago `credit` con `customerId`: valida cliente activo, límite y saldo disponible; **no** suma ni a efectivo ni a QR. `CashSessionSummary` agrega `creditSalesCents` y `customerPaymentsCashCents` (abonos en efectivo suman al esperado del turno donde se cobran).
  - Listo cuando: pruebas: venta a crédito dentro y fuera del límite; el esperado de caja no cambia por la venta a crédito y sí por un abono en efectivo; idempotencia.

  - Motivo: fuera de alcance por decisión de no registrar clientes; el crédito a proveedores (RF-COM-07) se mantiene.

- [~] [DIFERIDA] [A] **P6-09 Cuentas por cobrar: abonos y reporte** · M · Dep: P6-08
  - Hacer: `CustomersService.registerPayment`; `ReportsService.getReceivables(today)` con antigüedad de saldos (0–30, 31–60, 61–90, +90 días) por cliente; el abono no puede superar el saldo.
  - Listo cuando: pruebas con un caso por rango de antigüedad en centavos exactos.

  - Motivo: fuera de alcance por decisión de no registrar clientes; el crédito a proveedores (RF-COM-07) se mantiene.

- [~] [DIFERIDA] [A] **P6-10 Clientes y crédito: pantallas** · L · Dep: P6-09
  - Hacer: pantalla Clientes (Dueño: alta, límite, plazo, estado; abonos); en el POS, método de pago "Crédito" con selector de cliente que muestra el disponible; reporte de cuentas por cobrar en Reportes (Dueño).
  - Listo cuando: pruebas de UI por rol; flujo completo venta a crédito → abono → saldo 0.

  - Motivo: fuera de alcance por decisión de no registrar clientes; el crédito a proveedores (RF-COM-07) se mantiene.

- [ ] [A] **P6-23 Presentaciones, imágenes y combos: configuración** · M · Dep: F0 · Req: RF-INV-08, RF-INV-09, RF-POS-07
  - Hacer: alta, edición y activación de presentaciones, imágenes JPEG y combos con referencias válidas a productos.
  - Listo cuando: validaciones rechazan unidades menores a 2, imágenes ajenas al formato JPEG y componentes inexistentes.

- [ ] [A] **P6-24 Venta por presentación y combo** · L · Dep: F0, P6-23 · Req: RF-INV-08, RF-POS-07, R-12, R-13
  - Hacer: vender por presentación o combo, asignar PEPS por componente en una sola transacción y guardar precio vigente, reparto de precio y movimientos vinculados.
  - Listo cuando: caja x12 descuenta 8+4 entre lotes; el combo reparte Bs 90,00 como Bs 72,00/Bs 13,50/Bs 4,50 y falla sin cambios si falta stock de cualquier componente.

- [~] [DIFERIDA] **P6-11 Relevo de turno** · M · Dep: P3-05 · Req: RF-CAJ-04, R-09 (Should)
  - Hacer: al cerrar la caja, guardar el efectivo contado como sugerencia (`settings`); al abrir caja el siguiente vendedor ve "Sugerido por relevo: Bs X" y puede aceptarlo o corregirlo. La sesión nueva guarda `handoverFromSessionId?`.
  - Listo cuando: pruebas de la sugerencia y de que no se pierde el vínculo en el respaldo.

- [~] [DIFERIDA] **P6-12 Precios especiales** · M · Dep: P6-10 · Req: RF-POS-05, A-3 (Should)
  - Hacer: `SpecialPrice { id, customerId, productId, priceCents }` (siguiente versión del almacenamiento elegida por quien implemente); solo el Dueño las define; el POS aplica el precio al elegir cliente y lo muestra; `SaleLine.unitPriceCents` guarda el precio efectivo.
  - Listo cuando: pruebas: precio especial aplicado y reportado con su margen real; Vendedor no puede modificarlo.

- [~] [DIFERIDA] **P6-13 Conteo físico cíclico: dominio** · M · Dep: P6-03 · Req: RF-INV-07, A-7 (Should)
  - Hacer: `StockCount { id, createdAt, userId, lines: [{ lotId, expected, counted }], status: 'draft' | 'applied' }` (siguiente versión del almacenamiento elegida por quien implemente); aplicar genera un `adjustment` por diferencia con motivo "Conteo físico AAAA-MM-DD"; solo Dueño (`adjust_stock`); idempotente.
  - Listo cuando: pruebas de diferencias positivas, negativas y cero; no deja stock negativo.

- [~] [DIFERIDA] **P6-14 Conteo físico: pantalla móvil** · M · Dep: P6-13
  - Hacer: el Dueño elige categoría o productos, cuenta por lote desde el celular (teclado numérico, botones ≥44 px), revisa diferencias y aplica con confirmación.
  - Listo cuando: pruebas de UI del flujo completo.

- [~] [DIFERIDA] **P6-15 Punto de reorden sugerido** · M · Dep: P3-06 · Req: RF-COM-05, A-8 (Should)
  - Hacer: función pura en `purchases/domain`: consumo diario promedio de 30 días × días de reposición (7 por defecto) + `minStock`; si no hay ventas, `minStock`. Mostrar "Sugerido pedir: N" en Compras.
  - Listo cuando: pruebas con ventas conocidas y con cero ventas.

- [~] [DIFERIDA] **P6-16 Órdenes de compra** · L · Dep: P1-07 · Req: RF-COM-02 (Should)
  - Hacer: `PurchaseOrder { id, supplierId, lines, status: 'draft' | 'sent' | 'received' | 'cancelled', createdAt }` (siguiente versión del almacenamiento elegida por quien implemente); recibir una orden la convierte en `Purchase` (reutiliza `registerPurchase`, idempotente).
  - Listo cuando: pruebas de transiciones válidas/inválidas y de que recibir dos veces no duplica stock.

- [~] [DIFERIDA] **P6-17 Devoluciones y cambios a proveedores** · M · Dep: P6-16 · Req: RF-COM-04, A-9 (Should)
  - Hacer: `SupplierReturn` (siguiente versión del almacenamiento elegida por quien implemente): descuenta stock del lote con `adjustment` ("Devolución a proveedor <id>") y, si la compra fue a crédito, reduce el saldo hasta el pendiente (nota de crédito).
  - Listo cuando: pruebas: stock y saldo coherentes; no se devuelve más de lo que hay en el lote.

- [~] [DIFERIDA] **P6-18 Constancia digital de la venta** · S · Dep: P3-04 · Req: RF-POS-06 (Could)
  - Hacer: tras cobrar, pantalla con el detalle y botón "Compartir" (`navigator.share` con texto; sin impresión).
  - Listo cuando: prueba de UI y de que el texto usa `formatCents`.

- [~] [DIFERIDA] **P6-19 Historial de precios de compra** · S · Dep: P3-06 · Req: RF-COM-06 (Could)
  - Hacer: vista por producto/proveedor derivada de `purchases` (sin tablas nuevas).
  - Listo cuando: prueba con tres compras a costos distintos.

- [~] [DIFERIDA] **P6-20 Exportación para el contador** · M · Dep: P5-01, P3-06 · Req: RF-RPT-06, A-10 (Could)
  - Hacer: CSV de ventas, compras y gastos por rango de fechas; separador `;`, UTF-8 con BOM, montos con coma decimal; solo Dueño (`view_reports`); descargar con el helper compartido de P4-04.
  - Listo cuando: pruebas del formato (acentos, comas en descripciones escapadas, negativos).

- [x] [A] **P6-21 Revisión de trazabilidad final** · S · Dep: P6-10
  - Decisión de la persona responsable: los cinco Must que siguen 🟡 (RF-SEG-04, RNF-PLA-01, RNF-PLA-03, RNF-PLA-04 y RNF-PLA-05) se aceptan como limitaciones documentadas; no se inventa administración remota. RNF-PLA-01 y RNF-PLA-05 cambian a ✅ cuando la persona confirme las pruebas manuales del 13 de diciembre.
  - Hacer: actualizar `docs/TRAZABILIDAD.md`; todo **Must** debe estar ✅ o tener motivo explícito aceptado por la persona responsable. Lo diferido queda con el motivo "fuera del alcance de la entrega del 14 de diciembre de 2026".
  - Listo cuando: ningún Must queda sin estado, motivo y decisión documentados. Lo diferido queda con el motivo "fuera del alcance de la entrega del 14 de diciembre de 2026".

- [x] [A] **P6-22 COMPUERTA F6** · S · Dep: P6-21
  - Hacer: **VC**; actualizar `MEMORY.md`; commit y `git tag plan-f6-done`.

---

### FASE 7 — Calidad final

- [~] [DIFERIDA] **P7-01 Playwright (e2e)** · L · Dep: P6-22
  - Autorizado: `@playwright/test` (devDependency). Contra `npm run build && npm run preview`.
  - Flujos: (1) primer uso → login → crear categoría, producto y lote → abrir caja → vender en efectivo y por QR → cerrar caja con diferencia (explicación obligatoria); (2) exportar respaldo → vaciar datos → restaurar → entrar con contraseña; (3) Vendedor no ve costos ni reportes; (4) venta a crédito → abono; (5) **offline**: tras cargar, `context.setOffline(true)` y vender.
  - Listo cuando: `npm run e2e` verde en local; job opcional en CI.

- [~] [DIFERIDA] **P7-02 Actualización de la PWA sin interrumpir ventas** · M · Dep: P6-22 · Req: constitución III
  - Problema a verificar: con `registerType: 'autoUpdate'` el `registerSW` puede recargar la página al detectar versión nueva, aun a mitad de una venta, y `CacheFirst` para `document` puede servir un `index.html` viejo.
  - Hacer: cambiar a actualización con aviso (`registerType: 'prompt'`): banner "Hay una versión nueva. Actualizar" que solo recarga cuando el usuario lo confirma (y se recomienda no tener ticket abierto). Revisar `runtimeCaching` para no duplicar el precaché.
  - Listo cuando: prueba/manual documentada: con ticket abierto, una versión nueva no recarga la página sola.

- [~] [DIFERIDA] **P7-03 Accesibilidad y móvil** · M · Dep: P6-22
  - Hacer (skills permitidas `impeccable`/`ui-ux-pro-max`, solo en pantallas): revisar a 360 px y 768 px; botones ≥44 px; todo campo con `label`; foco visible; errores con `role="alert"`; contraste. Registrar hallazgos y corregir los de impacto alto.
  - Listo cuando: lista de hallazgos en `docs/ACCESIBILIDAD.md` con estado.

- [~] [DIFERIDA] **P7-04 Rendimiento final** · S · Dep: P6-22
  - Hacer: repetir `npm run bench` con todas las funciones nuevas y actualizar `docs/RENDIMIENTO.md`; verificar el cuota de almacenamiento (`SystemStatus`) con el volumen sembrado.
  - Listo cuando: números finales documentados frente a RNF-PLA-04/07.

- [~] [DIFERIDA] **P7-05 Seguridad final** · S · Dep: P6-22
  - Hacer: `grep` de `dangerouslySetInnerHTML`, `eval`, `localStorage` con datos sensibles, secretos; `npm audit`; revisar que ninguna función de dominio llame a `Date.now()`/`new Date()` sin reloj inyectable (salvo los adaptadores); documentar los límites de seguridad local en el README.
  - Listo cuando: lista de comprobaciones en `docs/SEGURIDAD.md`.

- [ ] [A] **P7-06 COMPUERTA FINAL de entrega** · S · Dep: P5-07, P6-22
  - Hacer: **VC**; crear `docs/RELEASE.md` con la lista de verificación manual (Apéndice D, puntos 2 y 3) y con las tareas `[DIFERIDA]` como "trabajo futuro"; `MEMORY.md` final (≤50 líneas); commit y `git tag entrega-2026-12-14`. No subir `package.json` a 1.0.0: quedan requisitos Should y Could pendientes.
  - Listo cuando: se cumple la "Definición de entrega" (Apéndice E).

---

## 7. Compuertas de fase (resumen)

Toda compuerta exige: **VC en verde**, `MEMORY.md` actualizado, HANDOFF actualizado, tag local `plan-fN-done` y push de la rama. Una fase no se da por terminada sin compuerta.

---

## 8. Supuestos de negocio (usar por defecto; confirmar con el dueño del negocio)

| ID | Supuesto |
| --- | --- |
| A-1 | **Crédito a clientes (R-10):** solo clientes registrados por el Dueño, con límite (`creditLimitCents`; 0 = sin crédito) y plazo (`creditDays`, 15 por defecto). El Vendedor puede vender a crédito dentro del disponible. Las ventas a crédito no suman a efectivo ni a QR; los abonos en efectivo suman al esperado del turno donde se cobran. |
| A-2 | **Anulación:** solo el Dueño, solo ventas de una sesión abierta, motivo obligatorio. Devuelve el stock al **mismo lote** con un movimiento `adjustment`. La venta anulada no cuenta en caja ni en reportes. |
| A-3 | **Precios especiales:** los define el Dueño por cliente y producto; se aplican al elegir el cliente en el POS; el Vendedor no edita precios. |
| A-4 | **Umbrales de vencimiento (R-03):** Cervezas 30, Vinos/Licores 60, Otros 30 días; editables por el Dueño. |
| A-5 | **R-04** (rechazo total ante stock insuficiente) queda confirmada como regla. |
| A-6 | **Relevo de turno:** el efectivo contado se sugiere como fondo del siguiente turno; no es automático. |
| A-7 | **Conteo físico:** solo el Dueño; las diferencias generan ajustes con motivo "Conteo físico AAAA-MM-DD". |
| A-8 | **Punto de reorden:** consumo diario medio de 30 días × 7 días de reposición + stock mínimo. |
| A-9 | **Devolución a proveedor:** baja el lote y reduce el saldo pendiente de la compra a crédito (nota de crédito). |
| A-10 | **CSV para el contador:** separador `;`, UTF-8 con BOM, coma decimal. |
| A-11 | **Bitácora:** ingreso correcto/fallido, usuarios (alta, baja, restablecimiento, cambio de contraseña), ajustes, mermas, cambios de precio/costo, anulaciones, exportar/importar respaldo, cierres con diferencia. |
| A-12 | **Respaldo/Dueño:** al restaurar, el Dueño que importa conserva su contraseña actual; el resto de usuarios queda sin contraseña hasta que el Dueño la restablezca. |

---

## Apéndice A — Plantilla de `docs/HANDOFF.md`

```markdown
# HANDOFF — se sobrescribe en cada checkpoint (el historial queda en git)

- Actualizado: AAAA-MM-DD HH:MM (America/La_Paz)
- Rama: plan/correccion-total · Último commit: <hash> <mensaje>
- Remoto sincronizado: sí / no

## Estado
- Fase actual: Fn · Tareas hechas: N de 31 (`[A]` y `[B]`, sección 0.5)
- Tarea en curso: Pn-nn — <título>

## Hecho (desde el último checkpoint)
- <archivos y pruebas que ya pasan>

## En progreso (cambios sin terminar)
- <qué estabas editando; `git status` resumido>

## Bloqueos / último fallo
- Comando exacto: `…`
- Error exacto: `…`
- Intentos: n/3

## Siguiente paso exacto
1. <una instrucción accionable inmediata, con el comando o el nombre de la prueba>

## Decisiones y supuestos tomados
- <qué, por qué>

## Última verificación
- VR: ✅/❌ · VC: ✅/❌ (fecha y comando)
```

## Apéndice B — Prompt de inicio (copiar y pegar)

```
Lee AGENTS.md, docs/HANDOFF.md y las secciones 0, 0.5, 1, 3 y 4 de docs/PLAN-CORRECCION.md.
Trabaja SOLO en la rama plan/correccion-total. Toma la siguiente tarea de la lista "Orden de ejecución" (sección 0.5)
que no esté en [x]; ignora las [DIFERIDA].
Haz una tarea por vez con TDD, verifica con su "Listo cuando", haz commit con el trailer
"Plan-Task: Pn-nn", marca la casilla, actualiza docs/HANDOFF.md y sigue con la siguiente.
Lee solo los archivos que la tarea lista en "Leer". No toques nada fuera de las autorizaciones
de la sección 2. Si notas que se acaba tu cuota: commit (wip si hace falta), reescribe
docs/HANDOFF.md y termina indicando el siguiente paso exacto.
```

## Apéndice C — Prompt de relevo (agente nuevo, mismo repositorio)

```
Estás relevando a otro agente que agotó su cuota. No rehagas lo que ya pasa.
1) git switch plan/correccion-total && git status --short && git log -n 10 --oneline
2) Lee docs/HANDOFF.md y las secciones 0, 0.5, 1, 3 y 4 de docs/PLAN-CORRECCION.md.
3) Si hay cambios sin commit: revísalos con git diff; si pasan la VR, comitéalos; si no, git stash con mensaje.
4) Re-ejecuta el "Listo cuando" de la ÚLTIMA tarea marcada [x]. Si falla, desmárcala y arréglala primero.
5) Toma la siguiente tarea de la sección 0.5 y continúa desde "Siguiente paso exacto" del HANDOFF.
Mismas reglas: una tarea por vez, TDD, commit con "Plan-Task: Pn-nn", HANDOFF actualizado.
```

## Apéndice D — Pasos humanos (el agente no puede hacerlos)

1. **Confirmar con el dueño del negocio** los supuestos de la sección 8 (en especial A-1, A-2 y A-12).
2. **Probar en teléfonos reales** (un Android y un iPhone): instalar la PWA, vender sin internet, cerrar y reabrir, exportar respaldo por "Compartir".
3. **Simulacro de desastre:** borrar los datos del sitio, abrir la app, crear el Dueño, importar el respaldo, comprobar que entra con su contraseña, que el stock y la caja coinciden y que los vendedores reciben contraseña nueva.
4. **Publicar en un hosting con HTTPS** y comprobar la instalación desde el celular.
5. Revisar con ojo humano lo que `AGENTS.md` exige: seguridad, casos borde sin manejar y dependencias nuevas.

## Apéndice E — Definición de entrega (14 de diciembre de 2026)

- VC verde: `npm run lint && npm run typecheck && npm run test && npm run build`.
- Todos los **Must** de `docs/TRAZABILIDAD.md` en ✅, o con el motivo escrito si no se alcanzaron (por ejemplo, cuentas por cobrar).
- Restaurar un respaldo en un dispositivo vacío deja al Dueño con acceso, probado por prueba automática (P1-04 y P1-05) y por el simulacro manual.
- Un Vendedor no ve costos ni reportes, ni por pantalla ni por servicio (P2-02).
- No quedan copias locales de `formatCents` ni `parseBsToCents` (P5-01) ni residuos de prototipos (P5-03). Las funciones de fecha repetidas se anotan como deuda técnica.
- README, MEMORY, TAREAS, REGLAS y CONTRATOS reflejan el código real, y `docs/RELEASE.md` lista lo diferido.
- Tag `entrega-2026-12-14`.
