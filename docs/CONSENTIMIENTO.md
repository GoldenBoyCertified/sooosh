# Propuesta de consentimiento para medir el uso (borrador, 19-nov-2026)

**Estado: aprobado por Juan el 19-nov-2026 «tal como se propone» (dos niveles, tras la primera búsqueda, 90 días, 5 identificadores, texto de búsqueda normalizado) y CONSTRUIDO. Versión del texto: `2026-11-19` (`CONSENT_VERSION`). Falta la revisión de un abogado antes de producción.**
Juan aprobó registrar: búsquedas, aperturas, postulaciones y descartes. Esto define cómo pedir permiso y qué se guarda.

## Principios
1. **Se pide permiso antes de registrar nada** (opt-in): sin respuesta o con «solo lo necesario», no se guarda ningún evento.
2. **Claro y corto**: qué guardamos, para qué, y qué NO guardamos. Sin textos legales largos en la primera pantalla.
3. **Dos niveles**, porque son usos distintos: mejorar *mis* recomendaciones, y ayudar a mejorar Sooosh para todos con datos agregados.
4. **Reversible**: se puede cambiar o borrar en cualquier momento desde un enlace «Privacidad».
5. **Sin identidad**: un identificador aleatorio del navegador (no el correo, no el nombre, no el CV).

## Cuándo y dónde se pregunta
En `/ofertas`, **justo después de la primera búsqueda** (la persona ya vio para qué sirve), como una franja inferior que no tapa los resultados. No se pregunta en la pantalla de subir el CV (ahí la persona está enfocada en otra cosa). Si la cierra sin elegir, vuelve a salir una vez más a la semana siguiente y luego no insiste.

## La pantalla (texto propuesto)

```
Mejora tus recomendaciones
Podemos recordar qué buscas, qué abres y a qué postulas para mostrarte
primero lo que más te sirve. No guardamos tu CV ni tu nombre.

  [ ] Para mí: ordenar mejor las ofertas según lo que hago
  [ ] Para todos: sumar mis búsquedas a estadísticas anónimas de mercado

  [ Aceptar las dos ]   [ Solo lo necesario ]            Ver qué guardamos
```
- «Aceptar las dos» activa ambos niveles; «Solo lo necesario» no activa ninguno; marcar casillas a mano permite elegir uno.
- «Ver qué guardamos» abre el detalle de abajo.

## Qué se guarda (nivel «Para mí» y «Para todos»)
| Evento | Datos | Para qué |
|---|---|---|
| Búsqueda | región, área, modalidad, orden, texto de la búsqueda (normalizado y solo si no parece un dato personal) | ordenar mejor, sugerir búsquedas, tendencias |
| Ofertas mostradas | identificadores de las ofertas que aparecieron en la página | saber qué se vio y qué no se abrió |
| Apertura de una oferta | id de la oferta, posición, encaje mostrado | aprender qué atrae |
| Postulación | id de la oferta, camino (LinkedIn, formulario, correo…) | aprender qué convierte |
| «Adaptar mi CV» | id de la oferta | idem |
| Descarte / guardado | id de la oferta | señal explícita de interés |

## Qué NO se guarda nunca
El contenido del CV, el nombre, el correo, el teléfono, las respuestas a formularios, el texto de las ofertas que escribas tú, ni la dirección IP.

## Reglas de los datos
- **Identificador**: aleatorio, generado en el navegador; no se une a ninguna cuenta (cuando existan cuentas, se pedirá un consentimiento nuevo para unirlos).
- **«Para mí»**: los eventos se asocian a ese identificador y solo se usan para ordenar *sus* resultados.
- **«Para todos»**: solo se usan **agregados**: una búsqueda o una tendencia se muestra únicamente si la hicieron **al menos 5 identificadores distintos**.
- **Retención**: eventos individuales **90 días**; los agregados (sin identificador) se conservan.
- **Borrar mis datos**: botón en «Privacidad» que elimina todos los eventos de ese identificador y genera uno nuevo.
- **Consentimiento versionado**: se guarda la versión del texto aceptado y la fecha; si el texto cambia, se vuelve a preguntar.
- **Dónde viven**: tabla `events` en Supabase, con RLS activo (el navegador no puede leerla; solo se escribe por el servidor).

## Datos técnicos
```
events(id, anon_id, at, kind, payload jsonb, level  -- 'personal' | 'agregado')
consent_log(anon_id, version, level, at)
```
La captura es una función `track(evento)` que **no hace nada** si no hay consentimiento vigente; el servidor lo vuelve a comprobar.

## Cuentas y CV guardado (26-nov-2026)
Esto es **aparte** de la medición de uso. Lo anterior («Qué NO se guarda nunca») habla de los eventos de medición; el CV que la persona valida y guarda en SU cuenta no pasa por ahí.
- **Qué se guarda en la cuenta**: solo el CV ya leído y validado por la persona (su contenido en formato estructurado, el nombre del archivo, tipo y peso, y la afinidad ATS medida). **Nunca** el archivo original ni su texto en la cuenta. (Mientras se lee, el archivo pasa por un almacén TEMPORAL de trabajo —cubo privado `cv-uploads` en producción, carpeta local en tu Mac—: solo el servidor lo toca, se borra al reemplazar o quitar el CV y, como red de seguridad, a las 24 h.)
- **Última versión ATS (30-nov-2026)**: también se guarda, en la misma fila del CV activo, la última versión ATS que la persona generó: el CV ya ordenado en formato ATS (contenido estructurado, solo lo que ya decía su CV), el resultado de su verificación y la fecha. **Nunca** los archivos PDF ni Word: se vuelven a armar al descargar. Sirve para mostrarla al volver a entrar sin generarla de nuevo, desde cualquier dispositivo. Si la persona corrige y vuelve a validar su CV, la versión guardada deja de mostrarse; la siguiente generación la reemplaza. Se borra con el CV o con la cuenta y va en la exportación de datos (`versionAts`).
- **Quién lo ve**: solo ella. Tabla `cvs` con RLS (la clave pública solo lee las filas propias; escribe el servidor filtrando por la sesión verificada).
- **Diseño de los CV (3-dic-2026)**: las opciones de «Diseño de tus CV» (fuente, tamaños, márgenes, alineación, número de hojas, etc.) y si el tamaño de hoja es «según tu país» se guardan en la fila del perfil (`profiles.cv_design`, migración 0033, máximo 4 000 bytes, RLS ya activa en `profiles`; escribe el servidor filtrando por la sesión verificada). Son preferencias, nunca datos del CV; se leen al abrir la app para que no se pierdan al recargar, salir y volver a entrar o cambiar de dispositivo, y se borran con la cuenta.
- **Cuándo se guarda**: al terminar de validar el CV (o al corregirlo y validarlo de nuevo), estando con sesión. Se avisa en la pantalla de entrada.
- **Historial**: el CV activo y hasta 9 anteriores; al cambiar de CV, el anterior pasa al historial.
- **Pendiente (fase 4, Ajustes)**: ver y borrar CV guardados, exportar y eliminar la cuenta con todos sus datos.
- Los eventos de medición siguen sin unirse a la cuenta (siguen con su identificador aleatorio).

## Extensión de formularios (8-dic-2026, Fase 4a)
Es una función aparte, que la persona activa a propósito en Ajustes → «Extensión de formularios» pulsando **«Conectar»**; no se activa sola ni forma parte de la medición de uso.
- **Qué se copia a la extensión**: el **CV** (hasta 3 MB; primero el ORIGINAL que subiste, mientras siga en el almacén de trabajo de 24 h; si ya venció, el PDF que se genera desde tu perfil; y si no hay ninguno, ninguno, y el panel lo avisa), solo para adjuntarlo a campos de archivo cuando la persona pulsa el botón; Fase 6, 10-dic-2026) y los valores que se pueden llenar y que salen del perfil de «Your resume» (nombre, correo, teléfono, ciudad, país, enlaces, empresa y cargo actuales). Lo sensible (género, raza, discapacidad, estatus migratorio, salario, número de documento…) no se copia. La copia vive únicamente en el almacenamiento de la extensión, en el navegador de la persona; la extensión nunca lee la cuenta ni inicia sesión.
- **Reenvío al guardar (10-dic-2026)**: si la extensión ya está conectada, cada vez que se guarda «Your resume» la app le reenvía en silencio los valores llenables (los mismos tipos de «Conectar»). No reenvía el CV en PDF, las preferencias ni el salario, y sin conexión previa no hace nada; solo el botón «Conectar» crea una conexión.
- **Preferencias en la cuenta**: «Aceptar solo las casillas de aceptación» y «Mostrar el botón Enviar en el widget» se guardan en `profiles.extension_prefs` (migración `0036`, RLS) y viajan a la extensión con «Conectar» o, si ya está conectada, solas. Las dos arrancan **apagadas**.
- **Expectativa salarial (Fase 4b, 9-dic-2026)**: la persona la escribe en Ajustes → «Expectativa salarial» (valor preferido y/o mínimo y máximo, moneda, periodo, bruto o neto) y decide con un interruptor si el widget puede llenarla. Se guarda en `profiles.salary_expectation` (migración `0037`, RLS) y **solo viaja a la extensión si el interruptor está activado**; en la extensión se guarda aparte de los datos del CV y «Desconectar y borrar» la elimina. Es un dato sensible: nunca se llena si la persona no la definió y la activó, nunca se inventa ni se convierte de moneda o periodo, y siempre pasa por la revisión del widget («Revisa») salvo que moneda, periodo y bruto/neto estén confirmados por el formulario. No se escribe en los registros del servidor.
- **Qué NO hace**: no envía formularios por su cuenta (el botón «Enviar», si se activa, exige un clic de la persona y su confirmación), no acepta casillas si la persona no activó la preferencia, no toca captchas.
- **Borrar**: «Desconectar y borrar» vacía todo lo guardado en la extensión (perfil, CV, preferencias y correcciones). Cerrar sesión, cambiar de cuenta o borrar los datos locales de la app le piden lo mismo. Sin sesión o sin conexión, la extensión no tiene datos.

## Aviso legal
En Colombia (Ley 1581 de 2012), Argentina (Ley 25.326) y Chile (Ley 19.628 y su actualización) el tratamiento de datos personales exige autorización previa, informada y revocable. Un identificador aleatorio ligado a hábitos de búsqueda puede considerarse dato personal. **Este texto no es asesoría legal: conviene que un abogado lo revise** antes de producción (política de tratamiento de datos, responsable, canal para ejercer derechos).

## Dónde está en el código
- Franja y diálogo: `components/privacy/` (franja tras la primera búsqueda; «Privacidad» al pie de `/ofertas` y del detalle, siempre disponible).
- Cliente: `lib/events/consent.ts` (decisión, identificador, `track()` que **no hace nada sin consentimiento**, borrar mis datos); lista cerrada de campos y saneado del texto: `lib/events/types.ts`.
- Servidor: `POST /api/consent`, `POST/DELETE /api/events`, `GET /api/trending` (`lib/events/server.ts`); tablas `events` y `consent_log` (migración `0008`, RLS sin políticas). El servidor **vuelve a comprobar** el consentimiento en cada envío (403 si no lo tiene), limita a 300 eventos por hora por identificador y borra lo de más de 90 días.
- Usos: «Para mí» reordena suavemente la lista por relevancia con lo que la persona abrió, guardó, adaptó, postuló o descartó (`lib/events/personalize.ts`; el orden de relevancia pesa más que el gusto); «Para todos» alimenta las «Populares» del buscador (solo con ≥ 5 personas distintas).

## Decisiones aprobadas
1. Los dos niveles y el momento (tras la primera búsqueda): **sí**.
2. Retención de 90 días y umbral de 5 identificadores: **sí**.
3. Texto de la búsqueda: **sí, normalizado y solo si no parece un dato personal**.

## (Histórico) Decisiones que se pidieron
1. ¿Los dos niveles y el momento (tras la primera búsqueda) te parecen bien?
2. ¿Retención de 90 días y umbral de 5 identificadores para lo agregado?
3. ¿Guardamos el texto de la búsqueda (normalizado), o solo región, área y filtros?

## Banco de historias (11-dic-2026)
Es una función aparte que la persona usa a propósito en Ajustes → «Banco de historias» (`/historias`). Guarda en su cuenta (`profiles.stories`, migración `0039`, RLS) hasta 12 **historias**: título, contexto, lo que hizo, resultado, una cifra, habilidades y un enlace opcional, todo escrito o confirmado por ella. «Sugerir desde mi CV» propone viñetas de «Your resume» tal cual (nunca redacta ni inventa). Son datos personales: no se registran en el servidor, se incluyen en «Descargar mis datos» (`bancoDeHistorias`) y se borran con la cuenta. Todavía no viajan a la extensión; cuando lo hagan será con «Conectar», como el resto.
