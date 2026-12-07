# Informe de la Fase 0 — extensión de formularios (parcial, 5-dic-2026)

Plan: `docs/PLAN-EXTENSION-FORMULARIOS.md`. Esta es la parte medida; al final queda lo que falta para cerrar la fase.
Todo lo de aquí sale de ejecuciones reales (scripts en `extension/scripts/`, fixtures en `extension/tests/fixtures/forms/`). Los experimentos corrieron con valores de PRUEBA y **sin enviar nada**.

## 1. Fixtures capturadas
- **13 formularios públicos** de empresas distintas: Greenhouse 6 (Clara, Discord, Reddit, Figma, GitLab, Airtable), Lever 4 (Spotify, Palantir, Wealthfront, Cred) y Ashby 3 (Ramp, Linear, Notion). Se guarda solo el `<form>` limpio (sin scripts, estilos ni campos ocultos) y un inventario de campos. Se capturan con `node extension/scripts/capture-fixtures.mjs` (WebKit de Playwright, sin ventana).
- **484 campos**, **290 etiquetas distintas**, **71 campos sin etiqueta** (≈ 15 %).
- Revisadas: no hay datos de personas (solo marcadores como `hello@example.com` y un correo público de privacidad de Discord).
- Workable, Teamtailor, BambooHR y SmartRecruiters quedan para completar: las API públicas probadas no devolvieron listados (Workable) o falta localizar el formulario.

## 2. Lo que la medición cambia del diseño
1. **No se puede depender de `<form>`.** Ashby arma el formulario con `div`. El detector busca campos y calcula el ancestro común.
2. **Radios y casillas: la etiqueta de cada opción es la respuesta** («Yes», «No», «Man»…). Hay que agrupar por `name` y tomar la pregunta del grupo (`fieldset`/`legend`, `aria-labelledby` del grupo o el texto previo). Sin esto, «Yes» se podría tomar por otro campo.
3. **Las etiquetas vienen duplicadas** («Email* Email», «Country* Country*»): se normalizan y se quitan los repetidos y los asteriscos.
4. **Hay controles internos que no son campos de la persona**: «Search» (dentro de desplegables, 6), «Attach» (botones de archivo, 11). Se ignoran.
5. **Los datos sensibles abundan** en estos 13 formularios: género, raza y etnia (con listas largas), veterano, discapacidad, pronombres, LGBTQ+, patrocinio de visa, autorización de trabajo, consentimiento de SMS y de WhatsApp, y casillas de términos. Confirma el Principio 5: lista cerrada de tipos que nunca se llenan solos.
6. **Muchas preguntas son abiertas y propias de cada empresa** («Why do you want to join Figma?»). Confirma que van vacías con «Redactar borrador».

## 3. Experimentos en Chromium (Playwright, sin ventana, perfil temporal)
Sobre el formulario real de Clara en Greenhouse (Chromium 159.0.8154.6):

| Pregunta | Resultado |
|---|---|
| ¿Chromium sin ventana carga una extensión MV3? | **Sí.** El script de contenido se ejecutó en la página real. |
| ¿El panel en Shadow DOM sobrevive al CSS de la página? | **El estilo sí** (tamaño de letra y colores intactos), **pero esta fila era un falso positivo en Greenhouse**: lo medí al instante, antes de que la página terminara de cargarse. Corregido el 7-dic-2026 en la sección 3e: Greenhouse elimina el panel después. |
| ¿`el.value = …` basta para llenar? | **No.** El apellido quedó vacío en el DOM y en el estado de React. |
| ¿Setter nativo + eventos `input`/`change`? | **Sí.** El valor quedó en el DOM **y** en el estado interno de React (nombre y correo). |
| ¿Se puede llenar nada más aparecer el campo? | **No.** Los valores escritos pronto se perdieron: al terminar de cargar, React los restableció. Esperando a que el DOM estuviera quieto (≈ 3 s medidos) el llenado se mantuvo. Los elementos **no** fueron reemplazados. |
| ¿Desplegable «Country» de Greenhouse? | Es un **selector de prefijo telefónico** (react-select): al elegir «Colombia» la señal de éxito es que el contenedor muestre «+57». Con teclado real funciona. Con un solo evento `input` + Enter, o con clic, **no**. Con eventos carácter a carácter (`keydown`, `beforeinput`, `input` de tipo texto, `keyup`) y luego Enter, **sí**. |

Reglas que salen de esto:
- Llenar siempre con el **setter nativo** y los eventos `input`, `change` y `blur`.
- **Esperar a que la página se calme** (sin cambios en el DOM durante un rato) antes de llenar, **volver a buscar** cada campo, **leer de vuelta tras un tiempo** y reintentar una vez si se perdió. Si sigue perdido, «No pude llenarlo».
- Desplegables personalizados: simular el teclado carácter a carácter; la señal de éxito se mide en lo que **muestra** la página, no en lo que escribimos.
- Para las pruebas automáticas, el arnés puede leer el estado de React desde el mundo de la página (`__reactProps`), cosa que la extensión no puede; sirve para comprobar que React aceptó el valor.
- Límite de estas mediciones: **una ejecución por experimento**. Antes de dar la técnica por estable hay que repetirla en la Fase 1 sobre más formularios.

## 3b. «Conectar»: cómo llega el perfil a la extensión (medido en Chrome, 5-dic-2026)
Experimento: `node extension/scripts/spike-connect.mjs` (extensión de prueba en `extension/spike-connect/`; la «app» es una página falsa servida con `page.route` en `http://localhost:3000`, sin servidor; solo datos de prueba; nada se envía). **11 de 11 comprobaciones en verde**, y una prueba de mutación confirmó que no son vacías: quitando la protección del puente, el ataque del iframe guardó `evil@evil.test` y 5 comprobaciones fallaron.

**Mecanismo que funciona:**
1. La app, al pulsar «Conectar», hace `window.postMessage({ source: "sooosh-app", type: "connect", profile: { fields: {…} } }, location.origin)`.
2. Un **script de contenido que solo se inyecta en los orígenes de la app** (`localhost:3000` en desarrollo y `sooosh.vercel.app`) recibe el mensaje **solo si viene de la propia página** (`e.source === window` y mismo origen) y lo pasa al servicio de fondo con `chrome.runtime.sendMessage`.
3. El servicio de fondo **verifica el origen del remitente**, se queda **solo con los tipos llenables** y valores de ≤ 300 caracteres, y los guarda en `chrome.storage.local`. Lo sensible (`gender`, `salary`, `national_id`) **no se guarda aunque la app lo envíe**.
4. En otro origen (Greenhouse real), el script de contenido pide el perfil al servicio de fondo, espera a que la página se calme, llena con el setter nativo, **lee de vuelta** y reintenta una vez; el estado interno de React coincidió con el DOM en nombre, apellido y correo.
5. «Desconectar» vacía todo el almacenamiento.

**Seguridad comprobada:** un iframe de otro origen dentro de la app (se confirmó que cargó y ejecutó su ataque) no puede conectar ni cambiar el perfil; un «conectar» enviado desde un script de contenido de un sitio que no es la app recibe `{ ok: false, error: "origen no permitido" }`; un valor largo se descarta.

**Lo que no prueba:**
- **Safari: probado por Juan el 7-dic-2026** (sección 3c). «Conectar» funcionó en `sooosh.vercel.app` y en `localhost:3000`, y el llenado de nombre, apellido y correo funcionó en el formulario real de Greenhouse. Lo que sigue sin probar en Safari: el reintento, el selector de prefijo telefónico, formularios que no sean el de Clara y que el perfil guardado sobreviva a que Safari suspenda el servicio de fondo con el paso del tiempo.
- **La app real.** Aún no existe el botón «Conectar» (Fase 4). Un script de contenido no puede saber si hubo un clic de la persona: si la página de la app se viera comprometida, podría conectar sin clic. Por eso el diseño guarda solo tipos llenables y la extensión debe mostrar siempre «Conectado» con opción de desconectar.
- **Llenado fuera de Greenhouse:** el llenado se probó con tres campos de Clara.
- **El reintento** no se ejercitó (la espera de 4 s bastó en esta ejecución).

## 3c. Safari: resultado y lecciones (probado por Juan, 7-dic-2026)
**Resultado:** la misma extensión de prueba, convertida a Safari, funcionó. En `sooosh.vercel.app` y en `localhost:3000` la consola de la página imprimió `{source: "sooosh-ext", type: "connected", ok: true, stored: 3, dropped: 0}` (script de contenido inyectado, servicio de fondo respondiendo, perfil guardado), y en `job-boards.greenhouse.io/clara/...` se llenaron First Name, Last Name y Email con los valores de prueba. No se envió ningún formulario.

**Lecciones que cambian el plan:**
1. **Un puerto dentro de un patrón de coincidencia impide que Safari pida el permiso.** Con `http://localhost:3000/*` Safari nunca listó `localhost` ni mostró el aviso, y el puente no respondía; con `http://localhost/*` apareció el aviso, la persona concedió el permiso y funcionó. **En el manifiesto, `localhost` va sin puerto** (el servicio de fondo sigue validando el origen exacto del remitente, `http://localhost:3000`).
2. **Safari exige que la persona conceda el permiso por sitio** (Ajustes → Extensiones → «Editar sitios web…», o el ícono de la barra). Sin permiso, la extensión no actúa y no hay error visible: la consola simplemente no recibe respuesta. **Significado del ícono de la extensión en la barra: blanco = sin permiso o inactiva en esa página; insignia naranja = está pidiendo permiso; azul = tiene permiso y está activa.** La extensión real debe explicar este paso a la persona al instalarla.
3. **«Permitir extensiones sin firmar» se desactiva cada vez que se cierra Safari** (Ajustes de Desarrollador). Solo aplica a pruebas; para uso diario hará falta firmar (Fase 7, decisión de Juan).
4. **El servicio de fondo (`background.service_worker`) funcionó en Safari 27 sin cambios** en el manifiesto; el riesgo que tenía anotado no se materializó, pero queda por comprobar su comportamiento tras mucho tiempo inactivo.

**Receta para compilar para Safari sin cuenta de pago (reproducible):**
```
xcrun safari-web-extension-converter <carpeta> --project-location <salida> --app-name <Nombre> \
  --bundle-identifier com.sooosh.<Nombre> --macos-only --swift --no-open --no-prompt --copy-resources
xcodebuild -project <salida>/<Nombre>/<Nombre>.xcodeproj -scheme <Nombre> -configuration Debug \
  -derivedDataPath <dd> CODE_SIGN_IDENTITY="-" CODE_SIGNING_ALLOWED=YES CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="" build
open <dd>/Build/Products/Debug/<Nombre>.app   # registra la extensión; luego se activa en Safari → Ajustes → Extensiones
```
- **El identificador del paquete debe tener la forma `com.sooosh.<Nombre>`** (igual al nombre de la app): con otra forma, el convertidor da a la app y a la extensión identificadores que no comparten prefijo y la compilación falla con «Embedded binary's bundle identifier is not prefixed with the parent app's bundle identifier».
- El convertidor avisa de que faltan íconos en el manifiesto; no impide nada, pero la extensión real los necesita.
- Comprobar el registro sin abrir Safari: `pluginkit -mAvvv -p com.apple.Safari.web-extension | grep -i <Nombre>`.

## 3e. El panel en Shadow DOM en cuatro plataformas (Chromium sin ventana, 7-dic-2026)
Experimento: `node extension/scripts/spike-panel.mjs` (extensión de prueba en `extension/spike-panel/`; no llena ni envía nada). Se mide, a los 5 s de cargar: si el panel sigue en la página, conserva su estilo, está dentro de la ventana y encima de todo, recibe un clic, acepta texto escrito (algunas páginas capturan el teclado) y sigue visible tras desplazar.
- **Greenhouse, Lever, Ashby y Bold (Recruitee): todo en verde** (una ejecución por plataforma), **pero solo después de un arreglo**: en la primera pasada **Greenhouse eliminó el panel** al terminar de cargar (React reconstruye el documento y quita lo que no es suyo); en Lever, Ashby y Bold ya sobrevivía. **Corrige lo que se afirmó en la sección 3**: aquella medición se hizo al instante y daba un falso positivo.
- **Arreglo:** el script vigila el documento (`MutationObserver` + una comprobación cada segundo) y, si el panel no está conectado, **vuelve a colocar el mismo elemento**, que conserva su Shadow DOM y sus eventos. Regla para el panel real: **no dar por bueno nada medido antes de que la página se calme, y reponer el panel si se quita**.
- **Límites:** el panel de prueba tiene su Shadow DOM en modo «open» (el real irá «closed»); es una sola ejecución; **no probado en Safari**; y el panel real tendrá mucho más contenido (lista de campos, textos legales con «Aceptar») que el de prueba.

## 3d. Una página que Juan pidió probar: Bold (Recruitee), 7-dic-2026
Formulario público `jobs.bold.co/o/product-manager-ai-bold-assistant/c/new`, de una plataforma que no habíamos visto (Recruitee). Números en `docs/BENCHMARKS.md`. Resumen:
- **Detector:** 4 campos llenables, 4 correctos, 0 errores críticos; sensibles 3 de 4 reconocidos. Caso fácil: la página declara `autocomplete` en nombre, correo y teléfono.
- **Llenado (WebKit sin ventana, datos de prueba, sin enviar):** nombre y correo funcionan con el setter nativo. **El teléfono falla con formato nacional**: `3000000000` quedó `+30 00000000` y el selector pasó a Grecia; con `+57…` quedó bien. Regla en el plan: teléfono solo en formato internacional y verificación comparando dígitos y el país del selector.
- **Consentimientos obligatorios:** la página exige marcar dos casillas (datos personales y uso de IA en la selección). La extensión nunca las marca; el panel debe decir «requiere tu aceptación».
- **Adjuntar el CV y marcar casillas (`node extension/scripts/spike-attach-bold.mjs`, WebKit sin ventana, archivo falso, todo lo que no es GET bloqueado, nada se sube ni se envía):** **sí funciona.** Asignar un `File` al `<input type="file">` con `DataTransfer` y disparar `input`/`change` hizo que la página mostrara el nombre del archivo; un clic de código sobre la casilla de autorización de datos la marcó. Lo que se bloqueó fueron solo los envíos de telemetría de la propia página (Sentry, analítica de Recruitee, Indeed, LinkedIn, captcha). **El obstáculo no es técnico:** la extensión necesita tener el archivo, y hoy el original solo vive en el navegador de la app (no se guarda en la cuenta). Hace falta decidir cómo llega (informe de Juan pendiente). Las casillas de consentimiento no se marcan solas: solo con un «Aceptar» de la persona por casilla (decisión de Juan pendiente).
- **Límite:** el código de llenado corrió en el mundo de la página, no como script de extensión; falta probar esta página con la extensión instalada en Safari y en Chrome (Fase 2).

## 4. Línea base del detector (hecha, 5-dic-2026)
Detalle y tabla en `docs/BENCHMARKS.md`. Un primer detector de reglas (`extension/core/fields.ts` + `detect.ts`), la verdad de referencia anotada a mano en cada conjunto (`expected.json`) y una prueba que los compara (`extension/tests/baseline.test.ts`).
- **Conjunto de entrenamiento** (13 formularios, 272 campos): 100 % de cobertura y precisión. **No vale como medición**: el diccionario se escribió mirando esas etiquetas.
- **Conjunto aparte** (12 formularios de otras empresas, 232 campos, anotado antes de ejecutar el detector): **cobertura 93,3 % (97 de 104), precisión 100 %, 0 errores críticos**, sensibles reconocidos 47 de 59. Los 7 campos no llenados quedaron vacíos.
- **Lo que las fallas enseñan para la Fase 1:** faltan reglas para «cargo actual» («Current/Most Recent Job Title»), «empresa más reciente», «Twitter / X profile», «LinkedIn Profile URL» y ubicaciones redactadas como pregunta; hay que reconocer como sensibles los reconocimientos de lectura/arbitraje, la elegibilidad legal, H-1B, la orientación sexual, «transgender» y el salario dicho como «CTC». El conflicto entre `name` y etiqueta (Paytm) se resolvió como se diseñó: el detector se abstuvo.
- **Conjunto en español y portugués** (7 formularios, 127 campos, anotado antes de ejecutar): **cobertura 90,6 % (48 de 53), precisión 98,0 %, 1 error crítico**, sensibles reconocidos 21 de 36. El error: un enlace llamado solo «Kavak» (`urls[Other]`) que se llenaría como sitio web por la señal del `name` sin apoyo de la etiqueta. Lecciones: una señal de `name` que la etiqueta no confirma debe quedar en «Revisa», no «Seguro»; en portugués «Nome» es ambiguo y se resuelve con el contexto del formulario («Nome» + «Sobrenome»); falta vocabulario sensible en portugués y español («nacionalidade», «orientação sexual», «CPF», «concordo»).
- **Formulario real de una plataforma local, Luk/Buk** (guardado por Juan, 7-dic-2026): 1 formulario, 7 campos, 6 correctos, 0 errores críticos. **No es una estadística.** Su valor es otro: Nombre, Apellido y Correo venían **ya rellenados**, el correo **desactivado** y «Chile» de país por defecto (la persona es colombiana). El detector acierta el tipo, pero llenar tal cual habría pisado datos y fallado en un campo bloqueado; de ahí el principio 8 del plan. También mostró que el selector de prefijo telefónico de Luk es un `select` de banderas y prefijos (`🇦🇷 +54`…), que exige un tipo de dato nuevo, «prefijo telefónico», derivado del teléfono del perfil.
- **Idioma, medido:** Greenhouse, Lever y Ashby **no** traducen su formulario por el idioma del navegador. Greenhouse traduce **por tablero** (Cabify en español, QuintoAndar en portugués); en los demás, español y portugués aparecen en las preguntas propias de la empresa.
- **Límites, importantes:** solo 4 plataformas; un único anotador (Claude); el conjunto aparte deja de serlo en cuanto se ajuste el detector mirándolo; y **no hay formularios de las plataformas locales** (Computrabajo, Buk, Gupy, Infoempleo): exigen cuenta o son formularios propios que no se pudieron guardar con una API pública.

## 5. Lo que falta para cerrar la Fase 0
1. **Más formularios de plataformas locales** (Computrabajo, Gupy, Infoempleo, Teamtailor): no se pueden capturar sin cuenta. Luk (Buk) ya está (un formulario, 7-dic-2026). Para más, Juan puede guardar el formulario de otras postulaciones reales que ya tenga abiertas (con `copy(document.querySelector("form")?.outerHTML || document.body.outerHTML)` en la consola de Safari; yo lo limpio antes de guardarlo), o se capturan con la extensión en la Fase 2. El español y el portugués de las plataformas internacionales ya están medidos.
2. ~~«Conectar» en Safari~~ **Hecho** el 7-dic-2026 (secciones 3b y 3c).
3. **Panel en Shadow DOM** en Lever y Ashby.
4. Una persona (Juan) revisa una muestra de las anotaciones de la verdad de referencia.
5. Fixtures de SmartRecruiters, BambooHR y Teamtailor si se localizan formularios públicos.

## 6. Archivos de esta fase
- `extension/scripts/capture-fixtures.mjs` — captura las fixtures (`holdout` como primer argumento captura el conjunto aparte).
- `extension/tests/fixtures/forms/` (13 formularios, entrenamiento) y `extension/tests/fixtures/holdout/` (12, aparte): `*.html`, `*.inventory.json` y `expected.json`.
- `extension/core/fields.ts` (extrae campos lógicos, agrupa radios y casillas) y `extension/core/detect.ts` (primer detector, sin IA).
- `extension/tests/baseline.test.ts` — mide los dos conjuntos.
- `vitest.config.mts` — ahora también busca pruebas en `extension/`.
- `extension/spike-connect/` y `extension/scripts/spike-connect.mjs` — el experimento de «Conectar» (sección 3b); el puente y el servicio de fondo son el punto de partida de la Fase 4.
- `extension/spike/` y `extension/scripts/spike-chromium.mjs`, `spike-combobox.mjs` — experimentos descartables. **No se borraron al empezar la Fase 1**: `extension/spike/content.js` guarda la técnica de los desplegables con eventos de teclado carácter a carácter (react-select), que hará falta en la Fase 6; se borran cuando el panel real y esa técnica los sustituyan (el conocimiento está en este informe).
