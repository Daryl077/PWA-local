# REGLAS.md - Reglas de negocio con ejemplos

Todos los datos son inventados. Los montos están en bolivianos (Bs). En el código se guardan en centavos enteros. De cada ejemplo sale al menos una prueba.

## R-01 Lotes y rotación PEPS (RF-INV-02, RF-INV-06)
El stock de un producto es la suma de sus lotes. Al vender, se descuenta primero del lote con vencimiento más próximo.

Ejemplo: producto "Cerveza 620 ml".
- Lote A: vence 2026-12-10, 5 unidades.
- Lote B: vence 2026-12-05, 2 unidades.
- Se venden 3 unidades. Salen 2 del lote B y 1 del lote A.
- Resultado: lote B queda en 0, lote A en 4, stock total pasa de 7 a 4.
- Se crean dos movimientos de venta, uno por lote.

## R-02 Lotes vencidos (RF-INV-03, RF-INV-05)
Un lote con vencimiento anterior a la fecha de hoy no se ofrece para vender. Si todo el stock restante está en lotes vencidos, la venta falla con `INSUFFICIENT_STOCK`.

Ejemplo: hoy es 2026-12-06. El lote B (vence 2026-12-05) no se vende. El lote A sí.

## R-03 Alerta de próximos a vencer (RF-INV-04)
Cada categoría tiene un umbral en días. Valores por defecto: Cervezas (30 días), Vinos/Licores (60 días), Otros (30 días). Solo el Dueño puede modificar este umbral.

Ejemplo: categoría "Cervezas" con umbral de 30 días. Hoy es 2026-11-20 y un lote vence el 2026-12-10. Faltan 20 días, entra en alerta. Un lote que vence el 2027-02-01 no.

## R-04 Venta sin stock suficiente
Si la cantidad solicitada supera el stock disponible (lotes no vencidos), la venta se rechaza completamente. No se realizan ventas parciales automáticas.
Mensaje de error: "Stock insuficiente. Quedan X unidades y quieres vender Y. Revisa el inventario o pide un ajuste al dueño."

Ejemplo: stock 7, venta de 8. Mensaje: "Stock insuficiente. Quedan 7 unidades y quieres vender 8. Revisa el inventario o pide un ajuste al dueño."

## R-05 Cobro en efectivo y vuelto (RF-POS-03, RF-POS-04)
Solo se aceptan pagos en efectivo (`cash`) o por QR con confirmación manual (`qr`). No existe cobro con tarjeta ni integración bancaria.
En efectivo: vuelto = recibido menos total. Si el recibido es menor al total, no se permite cobrar.

Ejemplos:
- Total Bs 87,50 (8750 centavos). Recibido Bs 100,00. Vuelto Bs 12,50.
- Total Bs 87,50. Recibido Bs 80,00. Error: "Falta Bs 7,50 para completar el cobro."

## R-06 Merma y baja de vencidos (RF-INV-05)
Una merma descuenta unidades de un lote, exige un motivo y calcula la pérdida con el costo de ese lote. Es un movimiento que no se edita ni se borra.

Ejemplo: se dan de baja 2 unidades de un lote con costo de Bs 8,00 cada una, motivo "vencido". Pérdida: Bs 16,00 (1600 centavos).

## R-07 Costo, ganancia y margen (RF-RPT-02)
Cada lote guarda el costo con el que ingresó. El costo de una venta es el costo del lote del que salió. Margen = (precio menos costo) dividido entre el precio. Solo el Dueño ve estos datos.

Ejemplo: precio Bs 15,00 y costo Bs 9,00. Ganancia Bs 6,00. Margen 40%.

## R-08 Caja por turno y arqueo (RF-CAJ-01, RF-CAJ-02, RF-CAJ-03)
Solo se puede vender con una caja abierta. Máximo un turno abierto por vendedor.
Esperado en efectivo = fondo inicial + ventas en efectivo - gastos de caja. Las ventas por QR se informan aparte y no suman al efectivo físico esperado.
Si el dinero contado difiere del esperado (`differenceCents !== 0`), la explicación es estrictamente obligatoria.

Ejemplo:
- Fondo inicial Bs 200,00. Ventas en efectivo Bs 1.350,00. Gastos pagados Bs 45,00.
- Esperado: 200 + 1350 - 45 = Bs 1.505,00.
- Contado: Bs 1.495,00. Diferencia: Bs -10,00 (faltante). Se exige explicación.

## R-09 Relevo de turno (RF-CAJ-04)
El vendedor saliente cierra su caja con arqueo. El entrante abre la suya con un fondo igual al efectivo contado que se le traspasa.

## R-11 Compras a proveedores y compras a crédito (RF-COM-01, RF-COM-03, RF-COM-07)
Solo el Dueño registra proveedores, compras y abonos (`manage_purchases`).
Toda compra ingresa uno o más lotes mediante `InventoryService.receiveLot`, dejando trazabilidad de `lotId` en cada línea.
En compras al contado (`paymentTerm: 'cash'`), `paidCents` es igual a `totalCents`.
En compras a crédito (`paymentTerm: 'credit'`), se exige fecha de vencimiento (`dueDate`), se registra `initialPaidCents` (puede ser 0) y los abonos posteriores se guardan como registros inmutables en `supplierPayments` sin superar el saldo pendiente (`totalCents - paidCents`).

Ejemplo: compra a crédito de Bs 2.000,00 el 2026-11-01 a 30 días. Vence el 2026-12-01. Abono inicial Bs 500,00. Saldo pendiente: Bs 1.500,00.


## R-12 Venta por presentación (RF-INV-08)
Una presentación activa fija unidades por presentación y precio vigente. Al venderla, el stock se descuenta en unidades individuales por PEPS; cada lote genera su propio movimiento y queda enlazado a la línea de venta. Una presentación debe contener al menos 2 unidades.

Ejemplo: una caja contiene 12 unidades y cuesta Bs 150,00; la unidad cuesta Bs 14,00. Al vender 1 caja se descuentan 12 unidades, no se recalcula el precio con el valor unitario. Si el lote 1 tiene 8 unidades y el lote 2 tiene 20, salen 8 del lote 1 y 4 del lote 2.

## R-13 Venta de combos (RF-POS-07)
Un combo tiene precio propio y componentes expresados en unidades. Solo se vende si todos sus componentes tienen stock suficiente; la comprobación y todos los descuentos se guardan en una sola transacción. Cada componente se descuenta por PEPS. El precio del combo se reparte entre los componentes proporcionalmente a sus precios normales, en centavos enteros: se redondea cada parte hacia abajo y los centavos sobrantes se asignan en orden de mayor residuo fraccionario; si hay empate, se usa el orden de componentes guardado en el combo.

Ejemplo: ron Bs 80,00, Coca-Cola Bs 15,00 y hielo Bs 5,00 suman Bs 100,00. Un combo a Bs 90,00 asigna Bs 72,00 al ron, Bs 13,50 a la Coca-Cola y Bs 4,50 al hielo. Si el combo requiere 1 ron, 1 Coca-Cola y 1 hielo, los tres deben tener stock antes de registrar la venta.

## R-14 Restauración de respaldo y contraseña del Dueño (supuesto A-12; RNF-PLA-06)
Al restaurar un respaldo, el Dueño que realiza la importación conserva su contraseña actual. Las demás cuentas quedan sin contraseña y el Dueño debe restablecerlas antes de que sus usuarios vuelvan a iniciar sesión.

Ejemplo: después de restaurar, el Dueño entra con su contraseña vigente; una cuenta de Vendedor necesita que el Dueño le asigne una contraseña nueva.

## R-15 Corrección de costo y vencimiento de un lote (RF-INV-10)
Solo el Dueño puede corregir el costo unitario y el vencimiento de un lote. La cantidad y el producto no cambian. Si el lote pertenece a una compra, se actualiza la línea y el total dentro de la misma transacción. El total nuevo se calcula como `total anterior + (costo nuevo - costo anterior) × cantidad de la línea`, para conservar el redondeo del total histórico.

Ejemplos:
- Una compra al contado tiene 12 unidades a Bs 12,00: total y pagado son Bs 144,00. Al corregir el costo a Bs 10,00, el total y `paidCents` pasan a Bs 120,00, sin saldo pendiente. Si el costo sube, el total y `paidCents` suben juntos.
- Una compra a crédito conserva lo pagado y su saldo es `totalCents - paidCents`. Si al corregir el costo el nuevo total queda por debajo de lo pagado, se rechaza la corrección y se pide revisar el costo o resolver el excedente con el proveedor.
- Si el total guardado de una compra es Bs 145,00 por redondeo de paquetes, cambiar el costo de una línea de 12 unidades de Bs 12,00 a Bs 10,00 baja el total en Bs 24,00: el nuevo total es Bs 121,00, no la suma recalculada de las líneas.

Limitación conocida: las ventas por unidad conservan el costo guardado en la línea y su ganancia histórica no cambia. Las ganancias de presentaciones y combos leen el costo actual del lote, por lo que corregirlo cambia la ganancia mostrada en esas ventas anteriores. Antes de guardar, se advierte cuántas unidades de ese lote se vendieron en cajas o combos y se pide confirmación. La ganancia registrada de una merma no cambia.
La edición de lotes no guarda registro de auditoría (quién, cuándo, valores anteriores). Pendiente para después de la entrega; requeriría un registro inmutable y una migración que agrega quien integra.

## R-16 Compra por paquete (RF-COM-08)

En cada línea de una compra se elige comprar por unidad o por una presentación activa del producto. Si el producto no tiene presentaciones activas, solo se puede comprar por unidad y la pantalla invita a crear una.

Con una presentación elegida, el Dueño ingresa la cantidad de paquetes y el precio de cada paquete en Bs. Las unidades que ingresan son `paquetes × unidades por presentación`. El stock y el lote siempre quedan en unidades, con vencimiento por lote.

Cada línea guarda dos importes distintos:
- `lineTotalCents`: el total exacto pagado por la línea, `paquetes × precio del paquete`.
- `unitCostCents`: el costo unitario del lote, redondeado al centavo más cercano (medio centavo hacia arriba).

`Purchase.totalCents` es la suma de `lineTotalCents`, no de `cantidad × unitCostCents`. Así el total de la compra y el saldo con el proveedor conservan el precio exacto aunque el costo unitario se redondee.

Ejemplos:
- 5 cajas de 12 unidades a Bs 120,00: ingresan 60 unidades, el costo unitario es Bs 10,00 y el total es Bs 600,00.
- 5 cajas de 12 unidades a Bs 100,00: ingresan 60 unidades. El costo unitario se redondea a Bs 8,33, pero el total exacto es Bs 500,00, no Bs 499,80.
- Compra a crédito de esas 5 cajas a Bs 100,00 con abono inicial de Bs 200,00: el saldo es Bs 300,00. Un abono de Bs 300,00 deja el saldo en cero.

El valor del lote (`60 × Bs 8,33 = Bs 499,80`) puede diferir en centavos del total pagado (Bs 500,00). Esa diferencia no se pierde: la deuda con el proveedor usa el total exacto de la compra. La ganancia de las ventas usa el costo unitario redondeado guardado en el lote. Al corregir el costo de un lote de compra por paquete se aplica R-15 sobre el total de la línea y de la compra.

## R-17 Edición y eliminación de combos (RF-POS-07)
Al crear o editar un combo, su precio debe ser entero y mayor que cero, y solo el Dueño puede gestionarlo (`manage_products`). Al editar un combo (precio, componentes o estado activo/inactivo), las ventas ya registradas conservan su copia histórica intacta (`unitPriceCents` y `components`).

Un combo solo puede eliminarse si nunca se vendió. Si ya aparece en alguna venta, la eliminación se rechaza con el código `COMBO_ALREADY_SOLD` y el mensaje: `"No se puede eliminar porque ya se vendió."` / `"Desactívalo para que no aparezca en Vender."` (tanto en la comprobación previa como si falla la restricción de clave foránea).

Ejemplo: un combo vendido a Bs 90,00 se edita a Bs 99,00 quitando un componente; la venta histórica conserva los Bs 90,00 y los componentes originales. Si se intenta eliminar, se rechaza con ese mensaje y puede desactivarse o reactivarse sin perder el historial.

## Pendientes por definir con el dueño
- Valores definitivos de umbral de vencimiento por categoría.
- Confirmación de regla R-04 (rechazo total ante stock insuficiente).
