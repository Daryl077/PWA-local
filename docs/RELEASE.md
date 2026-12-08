# Limitaciones y trabajo futuro

La persona responsable acepta estas cinco limitaciones para la entrega. Los estados de `docs/TRAZABILIDAD.md` permanecen 🟡 hasta que se complete la verificación correspondiente; no se presentan como requisitos cumplidos.

| Requisito | Limitación de esta entrega | Trabajo futuro |
| --- | --- | --- |
| RF-SEG-04 | Fuera de alcance por arquitectura local acordada con el dueño. La administración se realiza en el dispositivo del local. | Reconsiderar el requisito solo si el dueño acuerda cambiar la arquitectura y el alcance. |
| RNF-PLA-01 | Pendiente de prueba manual en teléfono real (persona, 13 dic). | Registrar el resultado de la prueba en el teléfono real; corregir cualquier problema encontrado antes de marcar ✅. |
| RNF-PLA-03 | Fuera de alcance por arquitectura local acordada con el dueño; la disponibilidad depende del dispositivo del local. | Reconsiderar el requisito solo si el dueño acuerda cambiar la arquitectura y el alcance. |
| RNF-PLA-04 | Sin medición; P3-01 diferida. No se afirma que se haya comprobado el objetivo de 500 ventas por hora. | Ejecutar P3-01 y documentar la medición antes de afirmar que se cumple el objetivo. |
| RNF-PLA-05 | Pendiente de prueba manual en teléfono real (persona, 13 dic). | Registrar el resultado de la prueba sin conexión; corregir cualquier problema encontrado antes de marcar ✅. |

## Destino de despliegue

El destino elegido es GitHub Pages para el repositorio `Daryl077/PWA-local`, bajo `https://daryl077.github.io/PWA-local/`. GitHub Pages sirve el sitio por HTTPS, requisito para instalar la PWA en teléfonos. La configuración de Vite usa `/PWA-local/` como `base`; publicar el sitio requiere habilitar GitHub Pages para el repositorio.

## Lista de verificación manual antes de la entrega

Estos pasos siguen pendientes. Ejecutarlos con datos inventados en teléfonos reales; anotar modelo, versión del sistema/navegador, fecha y resultado, sin guardar contraseñas en este documento. No marcar una casilla como hecha hasta probarla.

### Android

- [ ] Instalar la PWA desde la dirección HTTPS con Chrome.
- [ ] Cargarla una vez, desconectar internet y registrar una venta de prueba.
- [ ] Cerrar y volver a abrir la app sin internet; comprobar la venta y el stock.
- [ ] Exportar el respaldo usando **Compartir** y comprobar que el archivo quedó en otra ubicación.

### iPhone

- [ ] Añadir la PWA a la pantalla de inicio desde Safari.
- [ ] Cargarla una vez, desconectar internet y registrar una venta de prueba.
- [ ] Cerrar y volver a abrir la app sin internet; comprobar la venta y el stock.
- [ ] Exportar el respaldo usando **Compartir** y comprobar que el archivo quedó en otra ubicación.

### Simulacro de restauración

- [ ] Conservar una copia de prueba fuera del teléfono y borrar los datos del sitio en un dispositivo de prueba.
- [ ] Abrir la app, crear el Dueño e importar la copia.
- [ ] Comprobar que el Dueño puede entrar, que el stock y la caja coinciden con la copia, y que el Dueño puede asignar contraseñas nuevas a los Vendedores.

La prueba manual offline debe completarse antes de cambiar RNF-PLA-01 o RNF-PLA-05 de 🟡 a ✅. La restauración en dispositivo vacío también forma parte de la revisión final; esta lista no afirma que ya se haya ejecutado.

## Trabajo futuro diferido

Las siguientes tareas siguen fuera del alcance de esta entrega. Se conservan como trabajo futuro, con sus IDs del plan:

| ID | Trabajo futuro |
| --- | --- |
| P0-04 | Herramienta `plan:status`. |
| P2-05 | Frenar fuerza bruta e igualar tiempos. |
| P3-01 | Banco de pruebas de rendimiento. |
| P3-02 | Contrato C-3 y Dexie con índices. |
| P3-03 | Servicios con acceso indexado. |
| P3-06 | Reportes por rango e índice. |
| P3-07 | Compuerta F3. |
| P4-03 | Indicador y recordatorio del último respaldo real. |
| P4-04 | Nombre de archivo y exportación consistente. |
| P4-05 | Compuerta F4 y simulacro de restauración ampliado. |
| P5-02 | Utilidades compartidas para fechas. |
| P5-04 | Gobierno de skills. |
| P5-05 | CI más estricta. |
| P6-02 | Stock visible en el POS y alerta de stock mínimo. |
| P6-03 | Infraestructura y pantalla de bitácora. |
| P6-04 | Registro de eventos sensibles en la bitácora. |
| P6-05 | Dominio para anular ventas. |
| P6-06 | Caja y reportes compatibles con anulaciones. |
| P6-07 | Pantalla de anulación. |
| P6-11 | Relevo de turno. |
| P6-12 | Precios especiales. |
| P6-13 | Conteo físico cíclico en el dominio. |
| P6-14 | Pantalla móvil para conteo físico. |
| P6-15 | Sugerencias de punto de reorden. |
| P6-16 | Órdenes de compra. |
| P6-17 | Devoluciones y cambios a proveedores. |
| P6-18 | Constancia digital de venta. |
| P6-19 | Historial de precios de compra. |
| P6-20 | Exportación para el contador. |
| P7-01 | Pruebas end-to-end con Playwright, incluida venta offline. |
| P7-02 | Actualización de la PWA sin interrumpir ventas. |
| P7-03 | Auditoría final de accesibilidad y móvil. |
| P7-04 | Medición final de rendimiento y almacenamiento. |
| P7-05 | Revisión final de seguridad. |
