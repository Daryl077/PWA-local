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
