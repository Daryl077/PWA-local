# TRAZABILIDAD.md — Requisitos frente a código y pruebas

- Fuente: `docs/Requerimientos.md` (44 requisitos: 35 funcionales y 9 no funcionales).
- Fecha: 2026-12-07 · Rama: `plan/correccion-total`.
- Criterio: ✅ solo si existe código **y** una prueba automatizada que lo ejercita. 🟡 = hay código, pero falta una parte del requisito o una prueba concluyente. ❌ = no implementado.
- Prioridades tal como figuran en `docs/Requerimientos.md` (Must / Should / Could).

## Resumen

| Estado | Cantidad |
| --- | --- |
| ✅ Hecho | 27 |
| 🟡 Parcial | 7 |
| ❌ Falta | 10 |

Must pendientes o parciales: **RF-SEG-04** (🟡 por la administración remota, fuera del alcance local) y **RNF-PLA-01, 03, 04, 05, 06** (🟡 por pruebas de dispositivo, medición o respaldo aún en corrección).

## Inventario

| ID | Prioridad | Estado | Código | Prueba | Notas |
| --- | --- | --- | --- | --- | --- |
| RF-INV-01 | Must | ✅ | `src/features/inventory/domain/product.ts`, `inventory-catalog-service.ts`, `ui/ProductScreen.tsx` | `product.test.ts`, `inventory-catalog-service.test.ts`, `ProductScreen.test.tsx` | Catálogo con precio, costo, categoría y `minStock`. |
| RF-INV-02 | Must | ✅ | `src/features/sales/domain/sales-service.ts`, `inventory/domain/stock-logic.ts` | `sales-service.test.ts`, `stock-logic.test.ts`, `inventory-service.test.ts` | La venta descuenta stock por lote y registra movimientos. |
| RF-INV-03 | Must | ✅ | `src/features/inventory/domain/lot.ts`, `inventory-service.ts` (`receiveLot`) | `lot.test.ts`, `inventory-service.test.ts` | Cada lote guarda `expiryDate`. |
| RF-INV-04 | Must | ✅ | `inventory-service.ts` (`listExpiringLots`), `ui/ExpirationAlerts.tsx`, `domain/category.ts` | `inventory-service.test.ts`, `InventoryScreen.test.tsx`, `category.test.ts` | Umbral por categoría (`expiryAlertDays`). |
| RF-INV-05 | Must | ✅ | `inventory-service.ts` (`registerWaste`), `domain/stock-movement.ts` | `inventory-service.test.ts`, `stock-movement.test.ts` | Motivo obligatorio y pérdida calculada con el costo del lote. |
| RF-INV-06 | Should | ✅ | `inventory-service.ts` (`allocateForSale`), `domain/stock-logic.ts` | `sales-service.test.ts`, `stock-logic.test.ts` | PEPS por vencimiento más próximo. |
| RF-INV-07 | Should | ❌ | — | — | Conteo físico cíclico no existe. Diferida (P6-13/P6-14). |

## Punto de venta

| ID | Prioridad | Estado | Código | Prueba | Notas |
| --- | --- | --- | --- | --- | --- |
| RF-POS-01 | Must | ✅ | `src/features/sales/domain/sales-service.ts`, `ui/sales-screen.tsx` | `sales-service.test.ts`, `sales-screen.test.tsx` | Registra la venta con líneas por producto. La atomicidad total llega en P3-04 (`[B]`). |
| RF-POS-02 | Must | ✅ | `ui/sales-screen.tsx`, entidad `Product.isFavorite` | `sales-screen.test.tsx` | Favoritos, buscador y catálogo. |
| RF-POS-03 | Must | ✅ | `sales-service.ts`, cobro `cash` | `sales-service.test.ts` ("cobro y vuelto"), `sales-screen.test.tsx` | Vuelto y error de efectivo insuficiente en centavos. |
| RF-POS-04 | Must | ✅ | `sales-service.ts`, cobro `qr` con `receiptConfirmed` | `sales-service.test.ts`, `sales-screen.test.tsx` | Confirmación manual del comprobante; sin API bancaria. |
| RF-POS-05 | Should | ❌ | — | — | Precios especiales no existen. Diferida (P6-12). |
| RF-POS-06 | Could | ❌ | — | — | Constancia digital no existe. Diferida (P6-18). |

## Caja y turnos

| ID | Prioridad | Estado | Código | Prueba | Notas |
| --- | --- | --- | --- | --- | --- |
| RF-CAJ-01 | Must | ✅ | `src/features/cash/domain/cash-service.ts`, `ui/cash-screen.tsx` | `cash-service.test.ts`, `cash-screen.test.tsx` | Apertura y cierre con fondo inicial; un turno abierto por vendedor. |
| RF-CAJ-02 | Must | ✅ | `cash-service.ts` (`closeSession`) | `cash-service.test.ts` | Diferencia y explicación obligatoria (R-08). |
| RF-CAJ-03 | Must | ✅ | `cash-service.ts` (`addExpense`) | `cash-service.test.ts`, `cash-screen.test.tsx` | Gastos restan del efectivo esperado. |
| RF-CAJ-04 | Should | ❌ | — | — | Relevo de turno no existe. Diferida (P6-11). |

## Compras y proveedores

| ID | Prioridad | Estado | Código | Prueba | Notas |
| --- | --- | --- | --- | --- | --- |
| RF-COM-01 | Must | ✅ | `src/features/purchases/domain/purchases-service.ts`, `ui/PurchasesScreen.tsx` | `purchases-service.test.ts`, `PurchasesScreen.test.tsx` | Alta y edición de proveedores (solo Dueño). |
| RF-COM-02 | Should | ❌ | — | — | Órdenes de compra no existen. Diferida (P6-16). |
| RF-COM-03 | Must | ✅ | `purchases-service.ts` (`registerPurchase`), `inventory-service.ts` (`receiveLot`) | `purchases-service.test.ts` | Cantidad, costo, vencimiento y `lotId` por línea. La compra atómica llega en P1-06. |
| RF-COM-04 | Should | ❌ | — | — | Devoluciones a proveedor no existen. Diferida (P6-17). |
| RF-COM-05 | Should | ❌ | — | — | Punto de reorden no existe. Diferida (P6-15). |
| RF-COM-06 | Could | ❌ | — | — | Historial de precios no existe. Diferida (P6-19). |
| RF-COM-07 | Must | ✅ | `purchases-service.ts`, `domain/credit-alerts.ts` | `purchases-service.test.ts`, `credit-alerts.test.ts` | Compra a crédito, saldo y vencimiento; abonos inmutables. |

## Reportes

| ID | Prioridad | Estado | Código | Prueba | Notas |
| --- | --- | --- | --- | --- | --- |
| RF-RPT-01 | Must | ✅ | `src/features/reports/domain/reports-service.ts`, `ui/ReportsScreen.tsx` | `reports-service.test.ts`, `ReportsScreen.test.tsx` | Resumen por sesión/turno y vendedor. |
| RF-RPT-02 | Must | ✅ | `reports-service.ts` (`getProductProfits`, permiso `view_reports`) | `reports-service.test.ts`, `ReportsScreen.test.tsx` | Ganancias y margen solo para el Dueño; el servicio valida el permiso. |
| RF-RPT-03 | Must | ✅ | `src/features/sales/domain/customers-service.ts`, `src/features/sales/ui/customers-screen.tsx`, `src/features/sales/ui/sales-screen.tsx`, `src/features/reports/domain/reports-service.ts`, `src/features/reports/ui/ReportsScreen.tsx`, `src/app/routes.tsx` | `customers-service.test.ts`, `customers-screen.test.tsx`, `sales-service.test.ts`, `sales-screen.test.tsx`, `reports-service.test.ts`, `ReportsScreen.test.tsx`, `routes.test.tsx` | Clientes, crédito en POS, abonos, saldos por antigüedad y permisos por rol cubiertos. |
| RF-RPT-04 | Must | ✅ | `reports-service.ts` (`getWasteAndExpiryReport`) | `reports-service.test.ts` | Mermas y vencimientos por período. |
| RF-RPT-05 | Should | ✅ | `ui/ReportsScreen.tsx`, rutas de `src/app/routes.tsx` | `ReportsScreen.test.tsx`, `app.test.tsx` | Consulta en el dispositivo del local; ver desde otro celular queda fuera (nota de arquitectura). |
| RF-RPT-06 | Could | ❌ | — | — | Exportación para el contador no existe. Diferida (P6-20). |

## Seguridad y usuarios

| ID | Prioridad | Estado | Código | Prueba | Notas |
| --- | --- | --- | --- | --- | --- |
| RF-SEG-01 | Must | ✅ | `src/features/auth/domain/auth-service.ts`, `password.ts`, `first-run.ts` | `auth-service.test.ts`, `password.test.ts`, `FirstRunGate.test.tsx` | Usuarios individuales con PBKDF2. |
| RF-SEG-02 | Must | ✅ | `domain/permissions.ts`, `ui/guards.tsx` | `permissions.test.ts`, `guards.test.tsx`, `auth-service.test.ts` | Vendedor vende, consulta stock y abre su caja. P2-01/P2-02 endurecen el servicio y ocultan costos. |
| RF-SEG-03 | Must | ✅ | `auth-service.ts` (`createSeller`, `setSellerActive`), `ui/SellersScreen.tsx` | `auth-service.test.ts`, `SellersScreen.test.tsx` | Solo el Dueño crea, activa y desactiva. |
| RF-SEG-04 | Must | 🟡 | `domain/permissions.ts`, rutas y pantallas de administración | `permissions.test.ts`, `routes.test.tsx`, `app.test.tsx` | Todo el perfil local está cubierto; la administración remota queda fuera por la nota de arquitectura. |
| RF-SEG-05 | Could | ❌ | — | — | Bitácora no existe. Diferida (P6-03/P6-04). |

## Plataforma

| ID | Prioridad | Estado | Código | Prueba | Notas |
| --- | --- | --- | --- | --- | --- |
| RNF-PLA-01 | Must | 🟡 | PWA (`vite.config.ts`, manifest) e interfaz móvil en `src/features/*/ui` | `app.test.tsx`, `sales-screen.test.tsx` | Funciona en navegador móvil; falta la prueba manual en teléfono real (Apéndice D). |
| RNF-PLA-02 | Must | ✅ | Interfaz móvil con botones ≥44 px y flujos guiados | `app.test.tsx`, `sales-screen.test.tsx`, `cash-screen.test.tsx` | Operable con pocos toques; falta validación con personal real. |
| RNF-PLA-03 | Must | 🟡 | Datos locales sin backend | — | La disponibilidad depende del dispositivo del local (nota de arquitectura); no hay acceso remoto 24/7. |
| RNF-PLA-04 | Must | 🟡 | `sales-service.ts`, lecturas actuales | — | Sin medición de 500 ventas/hora; el banco de rendimiento P3-01 está diferido. |
| RNF-PLA-05 | Must | 🟡 | `vite-plugin-pwa`, datos en IndexedDB | — | El build genera service worker y precaché; falta prueba manual sin conexión. |
| RNF-PLA-06 | Should | 🟡 | `src/features/backup/domain/backup-service.ts`, `ui/BackupScreen.tsx`, `BackupReminder.tsx` | `backup-service.test.ts`, `BackupScreen.test.tsx`, `BackupReminder.test.tsx` | Exporta e importa, pero la restauración no reemplaza tablas append-only; lo corrigen P1-02 a P1-04. |
| RNF-PLA-07 | Should | 🟡 | Índices y lecturas actuales | — | Sin medición de 500 a 2.000 productos; los índices P3-02 están diferidos. |
| RNF-PLA-08 | Should | ✅ | Arquitectura local sin servidor | `npm run build` (PWA) | No hay costo de infraestructura mensual. |
| RNF-PLA-09 | Should | ✅ | `auth-service.ts` (`lock`, `logout`), `ui/LockOverlay.tsx`, `guards.tsx` | `auth-service.test.ts`, `LockOverlay.test.tsx`, `guards.test.tsx` | Contraseñas y bloqueo manual; el bloqueo automático llega en P2-04 (`[B]`). |

## Hallazgos que afectan al plan

1. **RF-RPT-03 está completo.** P6-08 a P6-10 implementan clientes, crédito en POS, abonos y reporte de antigüedad con acceso por rol.
2. **No hay contradicciones con la fase 6.** Todos los faltantes funcionales (`RF-INV-07`, `RF-POS-05/06`, `RF-CAJ-04`, `RF-COM-02/04/05/06`, `RF-RPT-06`, `RF-SEG-05`) ya están marcados `[DIFERIDA]`.
3. **Alerta de stock mínimo (futuro RF-INV-08):** `minStock` se guarda, pero no hay cálculo ni alerta. P6-02 está diferida, así que no se agrega tarea.
4. **RNF-PLA-06** no puede marcarse ✅ hasta que terminen P1-02 a P1-04; la matriz debe actualizarse en P6-21.
