# «Guardar en Sooosh» en Discord (app de usuario)

Aprobado por Juan el 21-dic-2026. Clic derecho sobre un mensaje → Apps → «Guardar en Sooosh». No hace falta ser administrador de ningún servidor: la app se instala en TU cuenta.

## Qué hace y qué no
- Solo actúa cuando la persona lo pide sobre UN mensaje. No lee canales ni se queda escuchando.
- De ese mensaje toma únicamente los ENLACES (hasta 3, sin enlaces de Discord ni GIFs). No guarda el texto, el autor ni nada más.
- Responde en privado (solo lo ve quien la usó).
- Se vincula una vez con la clave del Atajo (Ajustes → «Guardar desde Compartir»), escrita en una ventana privada de Discord (nunca como opción visible del chat). Anular o cambiar esa clave en Ajustes corta el vínculo al instante.

## Código
`app/api/discord/route.ts` (dirección de interacciones; valida la firma Ed25519 de Discord ANTES de leer nada), `lib/discord/*` (firma, vínculo, lógica), `scripts/discord-register.mjs` (registra la orden), tabla `discord_links` (migración 0054; solo el id de Discord).

## Puesta en marcha (una vez, la hace Juan)
1. https://discord.com/developers/applications → «New Application» → nombre «Guardar en Sooosh».
2. Menú «Installation»: activa «User Install» (puedes quitar «Guild Install»).
3. «General Information»: copia el **Application ID** y la **Public Key** (esta última no es secreta).
4. Menú «Bot» → «Reset Token» → copia el token. **Es un secreto: va solo a `.env.local`, nunca al chat ni al repositorio.**
5. En `.env.local` añade `DISCORD_APP_ID=…`, `DISCORD_PUBLIC_KEY=…` y `DISCORD_BOT_TOKEN=…`. En Vercel (Settings → Environment Variables) añade solo `DISCORD_PUBLIC_KEY`.
6. Registra la orden: `node --env-file=.env.local scripts/discord-register.mjs`.
7. En «General Information» → «Interactions Endpoint URL»: `https://sooosh.vercel.app/api/discord` → Save. Discord hace una prueba firmada; si falla, la clave pública de Vercel no coincide.
8. «Installation» → copia el enlace de instalación, ábrelo y elige «Add to my apps» (instalar en tu cuenta).
9. En Discord: clic derecho sobre un mensaje con un enlace → Apps → «Guardar en Sooosh». La primera vez pide la clave.
