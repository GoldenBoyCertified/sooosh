# Publicar la extensión en las tiendas (Fase 7, preparada el 10-dic-2026)

**Estado:** todo listo para subir; **no se ha pagado ni publicado nada**. Cada paso de abajo que cuesta dinero o usa tu cuenta lo haces tú.

## Costos (verificados el 10-dic-2026)
- **Chrome Web Store:** pago único de registro de **5 USD** (la cifra viene de fuentes secundarias: confírmala en la página de registro antes de pagar). https://developer.chrome.com/docs/webstore/register
- **Safari (App Store / Mac App Store):** Apple Developer Program, **99 USD al año** (varía por región). Sin él, la extensión solo corre con «Permitir extensiones sin firmar», que se apaga al cerrar Safari. https://developer.apple.com/support/enrollment/
- Rompen el «costo cero» solo si decides distribuir. Para uso propio no hace falta ninguno.

## Lo que ya está hecho
- Paquete para Chrome: `pnpm package:extension` → `extension/store/sooosh-extension-<versión>.zip` (extensión real, sin archivos de desarrollo).
- Política de privacidad pública: `/privacidad-extension` (la tienda pide una URL: `https://sooosh.vercel.app/privacidad-extension`). **Borrador: que la revise tu abogado.**
- Íconos 16/32/48/128 y manifiesto con solo los permisos necesarios.
- Safari: `pnpm build:safari` (firma ad hoc). Para la tienda, el proyecto de Xcode generado (`extension/safari/Sooosh`) se abre con una cuenta de desarrollador, se firma y se sube desde Xcode («Product → Archive»).

## Justificación de permisos (campo que pide Chrome)
- **activeTab:** actuar solo en la pestaña donde la persona pulsa el botón de la extensión, sin acceso a las demás.
- **scripting:** inyectar el script que lee los campos del formulario y los llena en esa pestaña, solo tras pulsar el botón.
- **storage:** guardar en el navegador el perfil que la persona conectó desde Sooosh y sus correcciones; nada sale del navegador.
- **Scripts de contenido en `sooosh.vercel.app` y `localhost`:** recibir el perfil cuando la persona pulsa «Conectar» en Ajustes de Sooosh.
- **Uso único:** llenar formularios de postulación con los datos que la persona entregó; no hay analítica, anuncios ni servidores propios.

## Textos de la ficha (borrador)
- **Nombre:** Sooosh: prellenar postulaciones
- **Resumen (≤ 132 car.):** Llena tus postulaciones con los datos de tu perfil. Tú revisas cada campo y tú envías.
- **Descripción:** Con un clic, Sooosh llena el formulario de postulación con tu nombre, contacto, enlaces y tu CV en PDF. Después te muestra qué llenó y qué debes revisar, campo por campo. Nunca envía el formulario por su cuenta, nunca marca consentimientos sin tu «Aceptar» y no toca preguntas sensibles (género, discapacidad, estatus migratorio). Tus datos se guardan solo en tu navegador y se borran con «Desconectar y borrar». Requiere una cuenta de Sooosh.
- **Categoría:** Productividad. **Idioma:** español.
- **Declaración de datos (Chrome):** maneja «información personal» y «contenido del sitio web»; no se vende ni se transfiere; no se usa para fines ajenos a la función; sin analítica.
- **Capturas** (las tomas tú, el panel sobre un formulario público como Bold): 1280×800.

## Pasos que haces tú
1. Chrome: registra la cuenta de desarrollador (5 USD), sube el zip, pega la URL de privacidad, la justificación de permisos y las capturas; la revisión tarda de horas a días.
2. Safari: únete al Apple Developer Program (99 USD/año), abre `extension/safari/Sooosh/Sooosh.xcodeproj`, elige tu equipo, archiva y sube a App Store Connect.
3. Cuando una tienda apruebe, añadir el ID de la extensión a `APP_ORIGINS`/pruebas si cambia el origen (hoy la extensión no depende de su ID).

## Riesgos de la revisión
- Chrome revisa con más detalle las extensiones que leen páginas: la justificación de `activeTab`/`scripting` y la política deben coincidir con el comportamiento real (no hay llamadas de red en el código; hay una prueba de seguridad para el resto).
- Las tiendas pueden pedir que el contenido sea útil sin cuenta; aquí la extensión necesita Sooosh. Se explica en la ficha.
