# Varias cuentas en un mismo dispositivo (aprobado por Juan el 21-dic-2026; máximo 4; solo con «Mantener sesión iniciada»)

## Cómo funciona hoy
- La sesión son dos cosas a la vez: las cookies de Supabase y la cookie firmada `ct_device`, que lleva el id de la persona.
- Si falta una de las dos, o el dispositivo está revocado en `trusted_devices`, no hay sesión.
- Supabase solo guarda una sesión por navegador.

## Idea
- Una cookie nueva, `ct_accounts`: httpOnly, secure, sameSite lax, cifrada con AES-GCM usando una clave derivada de `AUTH_DEVICE_SECRET`.
- Guarda por cada cuenta vinculada: id, nombre, correo, su cookie `ct_device` y su token de renovación de Supabase.
- Nunca guarda contraseñas ni el token de acceso, y el navegador no puede leerla (ni JavaScript ni extensiones).
- Máximo 4 cuentas, para que quepa en una cookie (menos de 4 KB).

## Vincular una cuenta
- Menú del selector: «Agregar otra cuenta».
- Antes de salir a Google, el servidor guarda en `ct_accounts` la cuenta actual (con su token de renovación vigente).
- Entra con Google con `prompt=select_account`; en la vuelta se registra el dispositivo nuevo, como hoy.
- La cuenta nueva queda activa y la anterior queda vinculada.

## Cambiar de cuenta
- Ruta nueva `POST /auth/cambiar` con el id de la cuenta; solo POST y con comprobación de origen (contra CSRF).
- El servidor descifra `ct_accounts`, renueva la sesión de la cuenta elegida con su token y reemplaza las cookies de Supabase y `ct_device`.
- Antes de cambiar, guarda el token vigente de la cuenta que se deja, porque Supabase lo rota.
- Si el token venció o se revocó, la cuenta se quita de la lista y se manda a Google con `login_hint`.
- Tras el cambio se recarga la página completa para que no quede estado de la cuenta anterior (igual que al cerrar sesión).

## Cerrar sesión y borrar datos
- «Cerrar sesión» cierra solo la cuenta activa y pasa a otra vinculada; si no hay otra, va al login.
- «Cerrar todas las sesiones» borra `ct_accounts` y revoca todos los dispositivos de la lista.
- «Quitar cuenta» la saca de la lista sin tocar sus datos.
- Los datos locales (CV, filtros) se limpian al cambiar de cuenta, con `clearLocalAccountData`, para no mezclar personas.

## Riesgos y cómo se cubren
- Robo de la cookie: no sirve en otro equipo porque cada `ct_device` está firmada y revocable, y los tokens van cifrados.
- Equipo compartido: «Mantener sesión» sigue valiendo solo donde se marcó; una cuenta sin recordar no se vincula.
- CSRF al cambiar: solo POST, mismo origen y sin parámetros en la dirección.
- Cuentas con sesión caducada: se limpian solas al intentar entrar.

## Piezas a tocar
- `lib/auth/accounts.ts` (cifrado, lectura y escritura), rutas `auth/cambiar`, `auth/vincular` y `auth/quitar`, y registro en `lib/auth/api-policy.ts` si alguna cae bajo `/api`.
- `AccountMenu`: lista de cuentas con la activa marcada, «Agregar otra cuenta» y «Cerrar sesión».
- Pruebas: cifrado y manipulación de la cookie, límite de 4, cuenta revocada, cambio sin sesión.
- Actualizar `docs/CONSENTIMIENTO.md` y `docs/DESIGN-SYSTEM.md`.

## Pendiente de decidir contigo
- ¿Máximo 4 cuentas está bien?
- ¿Se puede vincular una cuenta sin «Mantener sesión iniciada»?

## Estado
- Hecho: `lib/auth/accounts.ts` (cifrado y reglas, con pruebas), `lib/auth/linked.ts`, rutas `/auth/vincular`, `/auth/cambiar`, `/auth/quitar`, `/auth/salir` (pasa a otra cuenta o `?todas=1`), selector en `AccountMenu`.
- Sin probar con Google real: vincular y cambiar necesitan dos cuentas de Google; lo revisa Juan.
