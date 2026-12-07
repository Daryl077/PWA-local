# Requisitos añadidos

## RF-SEG-06 — Restablecer y cambiar contraseñas

- El Dueño puede asignar una contraseña nueva a una cuenta de Vendedor sin conocer la contraseña anterior.
- Cada usuario autenticado puede cambiar su propia contraseña después de verificar la actual.
- Las contraseñas nuevas tienen entre 8 y 128 caracteres; la nueva debe diferir de la actual.
- Las contraseñas se guardan con el hash PBKDF2 existente. Una cuenta de Vendedor con hash vacío puede iniciar sesión después de que el Dueño la restablezca.
