# Requisitos añadidos

Al cierre de P6-01, los requisitos nuevos implementados son RF-SEG-06 y RF-SEG-07. RF-RPT-03 es un requisito existente y se mantiene en `docs/Requerimientos.md` sin modificar.

## RF-SEG-06 — Restablecer y cambiar contraseñas

- El Dueño puede asignar una contraseña nueva a una cuenta de Vendedor sin conocer la contraseña anterior.
- Cada usuario autenticado puede cambiar su propia contraseña después de verificar la actual.
- Las contraseñas nuevas tienen entre 8 y 128 caracteres; la nueva debe diferir de la actual.
- Las contraseñas se guardan con el hash PBKDF2 existente. Una cuenta de Vendedor con hash vacío puede iniciar sesión después de que el Dueño la restablezca.

## RF-SEG-07 — Bloqueo automático por inactividad

- La app se bloquea después de 5 minutos sin actividad; el Dueño puede cambiar el intervalo o desactivarlo con 0 desde la sección Seguridad de Respaldo.
- La actividad de puntero o teclado reinicia el contador.
- El bloqueo oculta e inhabilita la app sin desmontarla, para conservar el ticket en curso al desbloquear.
