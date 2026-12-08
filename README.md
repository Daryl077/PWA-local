# Licorería PWA

Aplicación web instalable para administrar inventario, ventas, caja por turnos, compras y reportes de una licorería. Está preparada para funcionar sin conexión después de la primera carga y guarda sus datos en el dispositivo mediante IndexedDB. La prueba manual offline en un teléfono real sigue pendiente (RNF-PLA-05). No tiene servidor ni sincroniza datos entre dispositivos.

## Requisitos

- Node.js 22.12.0 o superior y npm para desarrollar y compilar.
- Un navegador compatible con PWA. Para instalarla en un celular, el sitio debe abrirse por HTTPS.

## Desarrollo y verificación

```sh
npm install
npm run dev          # servidor de desarrollo
npm run lint
npm run typecheck
npm run test
npm run build
npm run preview      # sirve la versión compilada
npm run context      # arma un paquete de contexto para un chat web
```

El destino de publicación es GitHub Pages: <https://daryl077.github.io/PWA-local/>. La compilación usa la ruta `/PWA-local/`. El flujo `.github/workflows/deploy-pages.yml` compila y publica en cada cambio que llega a `main`; también permite una ejecución manual. Para activarlo, integra el flujo en `main` y, en GitHub, abre **Settings → Pages → Build and deployment** y elige **GitHub Actions**. Hasta completar esos pasos, la dirección no está publicada.

## Instalar en el celular

Abre la dirección HTTPS publicada desde el navegador indicado:

- **Android:** abre el sitio en Chrome, toca el menú ⋮ y elige **Instalar** o **Instalar aplicación y crear acceso directo**. Confirma la instalación. [Ayuda oficial de Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=es).
- **iPhone:** abre el sitio en Safari, toca **Compartir**, elige **Añadir a pantalla de inicio** y confirma **Añadir**. Si aparece la opción, activa **Abrir como app web**. [Ayuda oficial de Apple](https://support.apple.com/en-mide/guide/iphone/iph42ab2f3a7/27/ios/27).

La opción de instalación y su nombre pueden variar con la versión del navegador. En iPhone no hay aviso automático de instalación.

## Copias de seguridad y restauración

En **Respaldo**, exporta un archivo JSON y guárdalo fuera del dispositivo o compártelo con otra ubicación. Antes de importar, la aplicación crea una copia previa y te pide confirmar que la guardaste o que no la necesitas; después muestra la fecha y los conteos del respaldo y del dispositivo antes de reemplazar los datos. La restauración sustituye los datos locales. Conserva las copias en un lugar seguro y prueba que el archivo esté disponible antes de depender de él.

Los archivos no incluyen hashes de contraseñas. Después de restaurar, el Dueño puede tener que asignar contraseñas nuevas a otras cuentas.

## Datos y límites de seguridad

- Los datos viven en IndexedDB del navegador en ese dispositivo. No se envían a un servidor ni se sincronizan con otros celulares.
- El navegador o el sistema operativo pueden borrar los datos locales. Haz copias de seguridad periódicas; conservar el archivo fuera del celular queda a cargo de quien lo administra.
- Las contraseñas se guardan con hash y los permisos se validan en la aplicación. Como no hay backend, esto no protege los datos frente a quien controla el dispositivo o el almacenamiento del navegador. Protege el celular, cierra la sesión al terminar y no compartas una sesión desbloqueada.
- El pago por QR se confirma manualmente al revisar el comprobante. La aplicación no se conecta con bancos ni valida pagos por su cuenta.

## Alcance

La app está pensada para uso local del Dueño y los Vendedores que él autorice. No ofrece administración remota, acceso desde otro dispositivo, sincronización en la nube ni recuperación de datos sin una copia de seguridad.
