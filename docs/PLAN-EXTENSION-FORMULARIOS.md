# Plan: extensión para prellenar formularios de postulación (5-dic-2026)

Idea de Juan (5-dic-2026): buscar trabajo agota porque cada empresa pide lo mismo, en español, inglés o portugués, en cientos de formularios. Sooosh ya tiene los datos de la persona. Una extensión del navegador detecta el formulario, lo prellena y deja que la persona confirme cada dato antes de enviar.

Esto activa lo que `docs/PLAN-POSTULACION.md` dejaba en «Después» («formularios de otras páginas (extensión del navegador)»). Aquel plan (P0–P3) sigue vigente para correo y Google Forms; este lo complementa.

## Decisiones de Juan (5-dic-2026)
1. **Dos etapas.** Etapa 1: prellenado completo. Etapa 2: la persona revisa y valida cada dato (puede fallar o confundirse un campo). La etapa 2 es el modo por defecto, no una opción.
2. **Debe funcionar de verdad en Chrome y en Safari.** Donde busca trabajo la mayoría es Chrome; Safari es donde Juan revisa.
3. **Navegador de pruebas:** excepción en `CLAUDE.md` («Navegador de pruebas»): el Chromium de Playwright, como script de pruebas, para la extensión y las pantallas de Sooosh de su flujo. El MCP de Playwright y su hook siguen exigiendo WebKit.
4. **Cuarta excepción a «solo shadcn»:** el panel de revisión vive dentro de la página de la empresa, fuera de la app. Usa los mismos tokens de color, tipografía y espaciado de la app, con CSS aislado en un Shadow DOM. Ese CSS se **genera** a partir de los tokens de `app/globals.css` y `docs/DESIGN-TOKENS.md` en el build; no se escribe a mano ni se inventan colores. Solo tema oscuro, como el resto. (Se añade a la lista de excepciones de `CLAUDE.md` en la Fase 0.)

## Principios (no se negocian)
1. **Nunca inventar datos.** Un campo se llena solo si el dato sale del perfil de la persona («Your resume»). Si falta, queda vacío y se avisa. Lo mismo para respuestas de texto libre: solo un borrador hecho con datos del CV, marcado «revisa».
2. **Nunca se envía solo.** El botón de enviar lo pulsa siempre la persona. Nada de postular en masa. *(Decisión de Juan, 7-dic-2026: el widget ofrece «Ir al botón de enviar» —baja, enfoca y resalta el botón de la página— y, si la persona lo activa en Ajustes, «Enviar», que pulsa el botón de la página solo cuando ella lo pide con un clic suyo en el widget y con una confirmación de una línea. Nunca por su cuenta, nunca en masa.)*
3. **Sin saltarse protecciones:** no se toca ningún captcha, no se llena un formulario que exija sesión en un sitio donde la persona no la tiene, no se esquiva ningún bloqueo.
4. **Reglas antes que IA.** El diccionario multilingüe resuelve la mayoría. Ollama local solo opina sobre campos ambiguos, con la etiqueta y las opciones del campo, **nunca con los datos de la persona**. Sin Ollama (por ejemplo, producción) el campo ambiguo queda vacío y se le pide elegir. Costo cero: ninguna API de IA en la nube.
5. **Datos sensibles: nunca automáticos.** Pretensión salarial, moneda, género, etnia, discapacidad, veterano, estatus migratorio, autorización de trabajo, fecha de nacimiento, documento de identidad, casillas de consentimiento y de términos. Solo si la persona los guarda expresamente en su perfil y los marca como «permitir llenar», y aun así pasan por la etapa 2.
6. **Todo local.** El contenido del formulario y los valores llenados no salen del navegador. Sin telemetría. Lo único que viaja a Sooosh es la lectura del perfil de la persona.
7. **Permisos mínimos.** Se prefiere `activeTab` + `scripting` (la extensión actúa solo cuando la persona pulsa) a permisos sobre todos los sitios.
8. **Nunca se pisa lo que la página ya tiene.** Un campo con valor, desactivado (`disabled`) o de solo lectura (`readonly`) no se toca; el panel dice «la página ya tenía X» y la persona decide. Salió de un formulario real (Luk, 7-dic-2026): Nombre, Apellido y Correo venían rellenados, el correo bloqueado, y «Chile» como país por defecto aunque la persona es colombiana. El extractor (`fields.ts`) debe exponer `disabled`, `readonly` y «tenía valor».

## Lo que ya existe y se reutiliza
- **El perfil.** `AccountResume = { cv: CV, updatedAt }` (`lib/profile/resume-shape.ts`), guardado en `profiles.resume` y servido por `GET /api/resume` (sesión obligatoria, `lib/auth/api-policy.ts`). Autoguardado y sincronización ya funcionan (`useResumeAutosave`, `ResumeSync`).
- **El favorito que lee ofertas** (`docs/LECTURA-DE-OFERTAS-DEL-NAVEGADOR.md`): patrón favorito → fragmento → validación → precarga, y las lecciones que costaron tiempo (selectores por sitio, `diag`, versión). La extensión no lo reemplaza: puede coexistir.
- **Textos de postulación** (`docs/PLAN-POSTULACION.md`, P2): respuestas típicas hechas solo con datos del CV y «Falta: …».
- **Consentimiento** (`docs/CONSENTIMIENTO.md`): se amplía con esta función.

## Arquitectura propuesta
```
extension/                  (en este repositorio, fuera del build de Next)
  core/                     TypeScript puro, sin DOM global: lo prueba Vitest
    dictionary/             es · en · pt: etiquetas → tipo de dato (nombre, correo, teléfono…)
    detect.ts               encuentra campos y calcula el tipo y la confianza
    map.ts                  tipo de dato → valor del perfil (o «sin dato»)
    fill.ts                 llena un campo y comprueba que quedó
  content/                  se inyecta al pulsar; abre el panel (Shadow DOM)
  background/               service worker: lee el perfil, guarda correcciones
  panel/                    UI de la etapa 2, con CSS generado desde los tokens
  tests/                    Vitest (núcleo) + Playwright Chromium (extensión)
```
- **Manifest V3, un solo código.** Chrome lo carga tal cual. Safari lo recibe con `xcrun safari-web-extension-converter` (ya instalado con Xcode 27.2 en el Mac de Juan) y la app contenedora de Xcode.
- **Cómo detecta un campo** (en orden, se detiene en la primera señal fuerte): atributo `autocomplete` → `name`/`id` → texto de la etiqueta (`for`, `aria-labelledby`, `aria-label`, ancestros) → `placeholder` → `type` → opciones del campo. Cada señal suma confianza; los textos se normalizan (tildes, mayúsculas, signos). Cada tipo de dato tiene su lista en es/en/pt.
- **Cómo llena.** No basta con asignar `.value`: frameworks como React ignoran el cambio. Se usa el *setter* nativo del elemento y se disparan `input`, `change` y `blur`. Los desplegables personalizados (Country y Currency en la captura de Greenhouse) se abren, se busca la opción y se hace clic como lo haría una persona. Después de llenar se **lee de vuelta** el valor; si no quedó, el campo se marca «no pude llenarlo».
- **Teléfono (medido en Bold, 7-dic-2026): solo en formato internacional.** Un campo de teléfono con máscara y prefijo (`+57`) interpretó un número nacional (`3001234567`) como si empezara por el prefijo de otro país y dejó `+30 01234567`, con el selector en **Grecia**. Con `+573001234567` quedó bien. Reglas: el perfil debe tener el teléfono con su prefijo (o el prefijo debe poder derivarse sin ambigüedad); si no, el campo queda en «Revisa» o vacío, nunca se rellena adivinando. Tras llenar, se **compara solo los dígitos** (la máscara reformatea: `+573001234567` → `+57 300 1234567`) y se comprueba que el país del selector sigue siendo el del perfil; si cambió, se revierte y se marca «no pude llenarlo».
- **Cómo llega el perfil a la extensión (decidido): copia local mínima con «Conectar».** La persona pulsa «Conectar» en Sooosh; la app entrega a la extensión una copia del perfil que se guarda solo en el almacenamiento de la extensión, con «Desconectar y borrar». La copia lleva **solo los campos que la persona permitió llenar**: lo sensible (Principio 5) no se copia, así que la extensión no puede llenar lo que nunca recibió. Se descartó pedir `GET /api/resume` en cada uso con la cookie de sesión: depende de reglas de cookies entre sitios que cambian entre Chrome y Safari y haría la extensión impredecible. La Fase 0 comprueba que el paso de datos de la app a la extensión funciona en los dos navegadores.
- **Ollama.** Se llama solo desde una ruta de la app (nueva en `lib/auth/api-policy.ts`, de sesión y pesada) o directo al servidor local de la persona si existe. En producción no hay IA local (memoria del proyecto: «IA local, producción con aviso»), así que el diseño no puede depender de ella.

## Etapa 2: el panel de revisión
- Un panel flotante, dentro de un Shadow DOM, con la lista de campos detectados: etiqueta del sitio, valor propuesto y estado.
- Estados: **Seguro** (señal fuerte y dato del perfil), **Revisa** (señal débil o dato derivado, como «años de experiencia», que se calcula de las fechas del CV y se marca), **Sin dato** (queda vacío), **No pude llenarlo**.
- Acciones por campo: aceptar, editar, vaciar. Arriba: «Aceptar los seguros». El panel resalta el campo en la página al pasar el cursor.
- **Correcciones recordadas.** Si la persona cambia un valor o rechaza una asignación, se guarda localmente por sitio y etiqueta normalizada, y la próxima vez pesa más que el diccionario.
- Antes de que la persona envíe, el panel avisa cuántos campos siguen en «Revisa» o «Sin dato». No bloquea el envío.
- Textos en español, con las reglas de `docs/CONTENT-DESIGN.md`. El idioma del formulario no cambia el del panel.

## Fases
Una fase por vez. Cada una termina con `lint`, `tsc`, `build` y `test` en verde, una entrada en `docs/STATUS.md` con su «Para revisar por Juan», y el visto bueno de Juan antes de seguir.

### Fase 0: medir antes de construir
- Guardar **12–15 formularios reales** como HTML (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Teamtailor, BambooHR) en `extension/tests/fixtures/`, **sin datos personales**, y anotar a mano qué debería llenarse en cada campo (verdad de referencia).
- Definir las métricas (abajo) y registrar la línea base en `docs/BENCHMARKS.md`.
- Resolver con pruebas pequeñas: que la entrega del perfil de la app a la extensión («Conectar») funcione en Chrome y en Safari; si Playwright Chromium carga la extensión en modo headless; si el panel en Shadow DOM sobrevive a los estilos de Greenhouse y Lever.
- Preparar `extension/` sin afectar `pnpm build`, `pnpm lint` ni `pnpm test` de la app.
- Añadir la cuarta excepción a `CLAUDE.md`.
- **Criterio de listo:** informe con la verdad de referencia, la decisión de conexión y los riesgos confirmados o descartados. Si el informe muestra que Safari no puede, se avisa a Juan antes de seguir.

### Fase 1: el núcleo
- Diccionario es/en/pt, detector, mapeo y llenado, solo en `core/`, sin navegador.
- Pruebas Vitest sobre las fixtures, incluidas etiquetas en los tres idiomas, campos sin etiqueta clara y datos faltantes.
- **Criterio de listo:** las metas de la sección de métricas, medidas y registradas; cero errores críticos en las fixtures.

**Metas de la Fase 1, fijadas el 7-dic-2026 ANTES de medir el conjunto de validación** (14 formularios congelados en el commit `c74e20d`; se mide una sola vez, al cerrar la fase, con `VALIDACION=1`):
- [x] El detector, el perfil, el plan y el llenado existen en `extension/core/` sin depender del navegador (`dictionary.ts`, `detect.ts`, `fields.ts`, `profile.ts`, `plan.ts`, `fill.ts`).
- [x] Pruebas con frases en español, inglés y portugués escritas aparte de las fixtures, campos sin etiqueta clara, datos faltantes, los estados del plan y el llenado simulando lo medido en páginas reales.
- [x] **0 errores críticos** en los cuatro conjuntos de desarrollo (entrenamiento, aparte, es-pt, local).
- [x] En el conjunto de **validación**: **0 errores críticos**, **precisión 100 %**, **cobertura ≥ 90 %** y **sensibles reconocidos ≥ 90 %**. Si no se cumple, no se ajusta el detector mirando esos fallos: se documenta, se captura un conjunto nuevo y se mide de nuevo. **Medido el 7-dic-2026, una sola vez: cobertura 99,2 %, precisión 100 %, 0 errores críticos, sensibles 81 de 81** (con las salvedades de `docs/BENCHMARKS.md`: casi todo en inglés y ~4 de cada 5 campos son estándar de la plataforma).
- [x] Las reglas de seguridad de la Fase 0 están en código y en pruebas: no pisar lo que la página ya tiene ni lo bloqueado; teléfono solo internacional y verificado por dígitos; «name» solo sin apoyo de la etiqueta no llena; consentimientos solo con «Aceptar» de la persona; lo sensible nunca se llena.

### Fase 2: extensión mínima en Chrome (etapa 1)
- Botón de la extensión → detecta → llena. Sin panel todavía: un resumen simple («Llené 8 de 11; te faltan: …»).
- Pruebas Playwright Chromium con la extensión cargada sobre las fixtures servidas en local, más una pasada en los formularios reales de Greenhouse, Lever y Ashby.
- **Criterio de listo:** en Chrome, un formulario real de cada una de las tres plataformas queda prellenado y nada se envía solo.

**Criterios de la Fase 2** (comprobados el 7-dic-2026; detalle y salvedades en `docs/STATUS.md` y `docs/BENCHMARKS.md`):
- [x] La extensión (Manifest V3) se construye con `pnpm build:extension` en `extension/dist`: servicio de fondo, puente con la app, script que llena y resumen en Shadow DOM con colores generados desde los tokens de la app. Permisos mínimos: `activeTab`, `scripting`, `storage`; actúa solo cuando la persona pulsa el botón.
- [x] El perfil llega con «Conectar» (la app lo envía; la extensión no lee la cuenta). Lo sensible no se guarda; los tamaños se acotan; «conectar» solo se acepta desde los orígenes de la app, con dos barreras (el puente solo se inyecta ahí y el servicio de fondo vuelve a comprobar el origen).
- [x] Llena con el setter nativo, espera a que la página se calme, **lee de vuelta**, reintenta una vez y dice lo que sigue perdido; no pisa lo que la página ya tiene ni lo bloqueado; no marca consentimientos; no toca lo sensible.
- [x] Widgets personalizados (react-select, autocompletado): estado **«manual»**, se dejan a la persona en vez de escribir texto que la página no registra (soporte en la Fase 6).
- [x] Teléfono acoplado a su selector de prefijo cuando el formulario los separa; un campo que solo trae «+57» cuenta como vacío; un mismo enlace no se escribe en dos campos.
- [x] **Nunca envía un formulario:** prueba estática (ningún `submit()`, `requestSubmit()` ni clic sobre un botón de enviar) y, en Chromium, 0 eventos `submit` y 0 casillas marcadas.
- [x] 16 pruebas en Chromium real sobre fixtures y páginas sintéticas (`pnpm test:extension`) y prueba de mutación: se rompieron tres protecciones (reintento, no pisar, origen del «conectar») y las pruebas fallaron en cada caso; una de ellas (el origen) **no se detectaba** hasta añadir una sonda que ejerce la segunda barrera.
- [x] **Pasada en formularios reales** (`REALES=1`, con red, toda petición que no sea una consulta de lectura se aborta): Greenhouse, Lever, Ashby y Bold quedan prellenados y no se envía nada.
- [x] **Probado por Juan en su Chrome el 7-dic-2026** (extensión sin empaquetar, versión real de `extension/dist`): el botón de la barra inyectó el script (el camino `activeTab`, que las pruebas automáticas no pueden ejercer), llenó el nombre completo, el correo y el teléfono (`+57 300 1234567` con Colombia), adjuntó el CV (`cv-prueba.pdf`) y mostró «Llené 4 de 4 campos»; dejó sin marcar las 3 casillas legales y sin tocar el salario. Con un primer perfil sin nombre completo ni CV listó bien «Te faltan (obligatorios): Nombre completo, CV». No se envió el formulario.

### Fase 3: el panel de revisión (etapa 2)
- [x] Panel en Shadow DOM, estados, acciones, «Aceptar los seguros», correcciones recordadas, CSS generado desde los tokens.
- [x] «Aceptar» por casilla de consentimiento (con el texto legal) y los botones «Ir al botón de enviar» y «Enviar» (este último solo si está activado; ver «Decisiones de Juan del 7-dic-2026, segunda tanda»). La prueba estática de seguridad cambia de «nunca hay un clic sobre un botón de enviar» a «solo hay UNO, en una función que exige un clic de la persona (`isTrusted`) en el widget».
- **Criterio de listo:** Juan revisa en su Chrome el panel con un formulario real y puede corregir cualquier campo.

### Fase 4: conexión con Sooosh y consentimiento
- [x] (4a) Implementar la conexión por copia local mínima, con «Conectar» y «Desconectar y borrar».
- [x] (4a) Rutas nuevas agregadas a `lib/auth/api-policy.ts` (una prueba falla si falta). Actualizar `docs/CONSENTIMIENTO.md`.
- Pantalla en Ajustes: qué campos se pueden llenar, cuáles son sensibles y están apagados.
- [x] (4a: los dos interruptores; 4b: la expectativa salarial) Ajustes nuevos (decisión de Juan, 7-dic-2026): interruptor «Aceptar solo las casillas de aceptación», interruptor «Mostrar el botón Enviar en el widget» y la sección de **expectativa salarial** (valor preferido, rango mínimo y máximo, moneda, periodo, bruto o neto). Van a la cuenta con RLS y con el consentimiento de `docs/CONSENTIMIENTO.md`; viajan en «Conectar», solo si están activados, y se reenvían si cambian mientras la persona está conectada. La extensión los guarda aparte de los datos del CV y «Desconectar y borrar» los elimina.
- [x] (4b) Inteligencia del salario en `extension/core`: tipos nuevos (cifra, mínimo, máximo, rango en un solo campo, moneda, periodo), detección de moneda y periodo a partir de la etiqueta y del entorno del campo, y formato del número (separadores de miles). Fixtures de preguntas salariales de Greenhouse, Lever, Ashby, Recruitee y plataformas locales, anotadas ANTES de ejecutar el detector.
- **Criterio de listo:** sin sesión o sin conexión la extensión no tiene datos; al desconectar se borra todo lo guardado.

### Fase 5: Safari
- [x] Convertir con `xcrun safari-web-extension-converter` y compilar con firma ad hoc (sin cuenta de pago): `pnpm build:safari` (`extension/scripts/build-safari.mjs`) construye la extensión real, la convierte y deja `extension/safari/build/Build/Products/Debug/Sooosh.app` (carpeta ignorada por git). `--open` abre la app para registrar la extensión; se comprueba con `pluginkit -mAvvv -p com.apple.Safari.web-extension | grep Sooosh`.
- [x] Íconos de la extensión (`extension/icons`, generados del logo con `node extension/scripts/icons.mjs`) declarados en el manifiesto; una prueba comprueba que existen.
- [x] Diferencias con Chrome (medidas en la Fase 0 y repetidas en la compilación): (1) un puerto en un patrón del manifiesto impide que Safari pida el permiso (`localhost` va sin puerto; hay una prueba); (2) Safari pide el permiso **por sitio** (Ajustes → Extensiones → «Editar sitios web…» o el ícono de la barra); sin él la extensión no actúa y no hay error visible; (3) «Permitir extensiones sin firmar» se apaga cada vez que se cierra Safari; (4) el resto de las APIs que usa el código (`runtime`, `storage`, `scripting`, `action`) funcionó sin cambios en la prueba de la Fase 0. El panel usa Shadow DOM, animaciones web (`element.animate`) e íconos SVG: nada específico de Chromium.
- [ ] **Criterio de listo (de Juan):** prellenar y revisar un formulario real en su Safari. Lo verifica él (el robot no puede activar la extensión en Safari).

### Fase 6: lo difícil (decisiones con datos, 10-dic-2026)
Datos de las 48 fixtures guardadas (Greenhouse, Lever, Ashby, Workable, Recruitee, plataformas locales): 74 áreas de texto (≈ 1,5 por formulario), 81 campos de archivo (CV y carta), **0** formularios dentro de un `iframe`, ningún formulario por pasos (los que lo son exigen cuenta).
- **Preguntas abiertas: NO SOPORTADO en la extensión (decisión).** La extensión solo guarda los valores llenables (nombre, contacto…), nunca el texto del CV, y no llama a la IA. Redactar una respuesta exige el CV completo y Ollama, que viven en la app. Se queda en «Llénalos tú» y la respuesta sale de la app (P2 del asistente de postulación: «carta y respuestas»). Una plantilla con solo el nombre y la ciudad no aportaría nada y rozaría inventar.
- **Subida del CV a campos de archivo: SOPORTADO.** «Conectar» ahora entrega también el CV en PDF (el mismo de «Descargar»; `cvFileForExtension` en `lib/extension/bridge-client.ts`; tope 3 MB, el de la extensión). Si no se pudo crear o pesa más, el aviso lo dice y la persona lo adjunta desde el panel (zona para soltar o tocar). La carta de presentación en archivo no se llena.
- **Formularios por pasos: SOPORTADO pulsando el botón en cada paso.** Cada pulsación lee solo los campos que hay en ese momento y no pisa lo ya lleno; el panel de un paso reemplaza al anterior (prueba en Chromium con un formulario que cambia de paso con JavaScript). Workday y similares exigen cuenta: no se pudieron guardar ni medir, quedan como **no verificados**.
- **Formularios dentro de un `iframe`: NO SE LLENA, SE OFRECE ABRIRLO.** `activeTab` solo cubre la página de arriba; cubrir marcos de otros sitios obligaría a pedir acceso a todos los sitios. Cuando la página no tiene formulario propio pero sí un marco de una plataforma de empleo conocida (o con pinta de postulación), el panel dice «El formulario está dentro de otro marco de la página y ahí no puedo llenarlo» y ofrece un enlace que lo abre en su propia pestaña (`extension/core/frames.ts`, probado en Chromium).
- [x] **Criterio de listo:** cuáles se soportan y cuáles no, decidido con datos y documentado arriba.

### Pruebas ampliadas (10-dic-2026, pedido de Juan)
Latinoamérica y Colombia: 23 formularios nuevos más los 48 anteriores (71 en total), con medición de detección y llenado real en Chromium. Resultados y límites en `docs/BENCHMARKS.md` («Latinoamérica y Colombia»). Workday y SuccessFactors (Rappi, AB InBev corporativo, bancos) exigen cuenta y no se pueden medir.

### Fase 7: distribución (decisión de Juan, no se empieza sola)
- Publicar en la tienda de Chrome y en la de Safari tiene costos de cuenta de desarrollador (verificar valores vigentes antes de decidir) y revisión de las tiendas. Rompe el «costo cero» solo si Juan decide distribuir; para uso propio no hace falta.
- **Estado (10-dic-2026): preparada, sin publicar** (ver `docs/EXTENSION-TIENDAS.md`: paquete, privacidad, permisos, ficha y costos; falta que Juan decida y pague).
- Antes: no empezada, a propósito. Para el uso propio de Juan ya sirve: Chrome con «Cargar descomprimida» (`extension/dist`) y Safari con `pnpm build:safari`. Lo que dejaría de ser gratis o requiere su decisión: cuenta de Chrome Web Store (pago único), Apple Developer Program (anual; sin él Safari exige reactivar «Permitir extensiones sin firmar» cada vez que se abre), política de privacidad pública y revisión de las tiendas. Cuando Juan decida, el trabajo es empaquetar, textos de la ficha, política de privacidad y justificar cada permiso.

## Métricas (metas propuestas; se confirman con la línea base de la Fase 0)
- **Cobertura:** campos que la extensión reconoce ÷ campos que deberían llenarse.
- **Precisión:** campos llenados con el dato correcto ÷ campos llenados.
- **Error crítico:** un campo llenado con un dato equivocado (por ejemplo, el correo en el teléfono). **Meta: 0 en las fixtures.** Ante la duda, el campo queda en «Revisa», no se llena en silencio.
- **Tasa de corrección en la etapa 2:** correcciones de la persona ÷ campos llenados. Indica si el diccionario falla.
- Todo número que se cite sale de una medición propia registrada en `docs/BENCHMARKS.md`.

## Riesgos
| Riesgo | Qué hacemos |
|---|---|
| Desplegables y componentes personalizados de cada sitio | Fase 0 mide cuáles fallan; el campo se marca «no pude llenarlo» y se lee de vuelta para comprobar. |
| Formularios por pasos o dentro de `iframe` | Fuera de la etapa 1; se atacan en la Fase 6. |
| Llenar un dato en el campo equivocado | Confianza por señales, nunca llenar bajo el umbral y etapa 2 por defecto. |
| Un sitio cambia su formulario | El campo falla con gracia (vacío), nunca inventa. Las fixtures delatan el cambio. |
| Datos sensibles llenados sin querer | Lista cerrada de tipos que nunca se llenan solos (Principio 5) y una prueba que lo verifica. |
| Los términos de los sitios o de las plataformas de empleo | La acción la dispara la persona sobre lo que ve; **no está revisado legalmente**, igual que el favorito. Revisarlo antes de abrir Sooosh al público. |
| Safari se comporta distinto a Chrome | Se mide en la Fase 0 y se revisa en el Safari de Juan en la Fase 5; que funcione en Chromium no basta. |
| Copia local del perfil en la extensión | Solo con «Conectar» explícito, solo en el almacenamiento de la extensión y con «Desconectar y borrar». |
| Fixtures con datos personales | Se guardan sin datos de personas reales; revisión antes de cada commit. |

## Pruebas
- **Vitest** sobre `core/` y las fixtures (diccionario, detección, mapeo, datos sensibles, no inventar).
- **Playwright Chromium** (script, no MCP) para la extensión cargada, perfil temporal aislado, headless si se puede.
- **A mano por Juan:** su Chrome y su Safari, con formularios reales. Yo no tomo capturas ni reviso imágenes salvo que Juan lo pida.
- La app web se sigue probando en Safari/WebKit. Si una fase cambia la app (rutas, Ajustes, consentimiento), esa entrega publica con `[publicar]`; la extensión no se despliega en Vercel.

## Decisiones de Juan del 7-dic-2026 (a raíz de la prueba en Bold)
1. **«Conectar» entrega también una copia del CV en PDF a la extensión** (el que la persona elija: el original que subió o el CV ATS generado). Se guarda solo en el almacenamiento de la extensión y «Desconectar y borrar» la elimina junto con el perfil. La extensión lo adjunta asignando el archivo al campo de carga (`DataTransfer` + eventos `input`/`change`; medido en Bold). Pendiente de medir: el tamaño máximo que aguantan Chrome y Safari al pasar el archivo de la app a la extensión y al guardarlo.
2. **Las casillas de consentimiento nunca se marcan solas, pero el panel ofrece «Aceptar» por casilla.** El panel muestra el texto legal completo de cada casilla y un botón «Aceptar»; la extensión la marca solo cuando la persona lo pulsa. Aplica a datos personales, uso de IA en la selección, mensajes de texto y similares; no aplica a género, raza, salario ni demás datos sensibles, que siguen sin llenarse.

## Decisiones de Juan del 7-dic-2026, segunda tanda (después de probar la extensión en su Chrome)
1. **Botones de envío en el widget:** «Ir al botón de enviar» siempre; «Enviar» opcional (apagado por defecto, se activa en Ajustes, con confirmación de una línea). Resuelve botones que quedan muy abajo o con poca accesibilidad. Límites conocidos: no se toca un captcha (se avisa a la persona); en formularios por pasos «Continuar» no es «Enviar»; algunas webs rechazan clics hechos por programa, y entonces se deja a la persona. El clic solo cuenta si viene de la persona en el widget (el Shadow DOM cerrado y `isTrusted` lo garantizan).
2. **Aceptar casillas por la persona, en Ajustes:** un interruptor (apagado por defecto) para que el widget acepte **todas** las casillas de aceptación, obligatorias y opcionales (decisión de Juan). El widget lista cada una que aceptó, con su texto, y un «Deshacer». Lo demográfico (género, raza, discapacidad…) NO entra: sigue sin llenarse.
3. **Expectativa salarial inteligente, en Ajustes y en el widget:** la persona define en la app un **valor preferido** y/o un **rango** (mínimo y máximo), con **moneda**, **periodo** (mensual o anual) y si es **bruto o neto**. Esos datos los pone ella; nunca se inventan. El widget detecta qué pide cada formulario: una cifra, un rango en dos campos («mínimo / máximo», «desde / hasta») o un rango en un solo campo de texto, y la moneda y el periodo a partir de la etiqueta y del entorno del campo (por ejemplo el «COP» que Bold pone junto al campo, o un desplegable «Currency»). Si la moneda, el periodo o bruto/neto no coinciden, no lo llena y lo dice; si no puede confirmarlos, lo llena marcado «Revisa» para que la persona lo confirme. Se mide con fixtures anotadas antes de ejecutar el detector, como el resto.

## Decisiones técnicas (5-dic-2026, tomadas por Claude por delegación de Juan)
Criterio: que funcione correctamente, sea efectiva y segura, y haga lo que Juan pidió (prellenar y que la persona valide cada dato).
1. **Dónde vive:** `extension/` en este mismo repositorio, **fuera del build de Next** pero dentro de `pnpm lint`, `pnpm exec tsc --noEmit` y `pnpm test`, para que nada quede sin comprobar. Así comparte el tipo `CV` (`lib/schemas/cv.ts`) con la app y no se desfasa del perfil.
2. **El favorito no se extiende a formularios.** Se queda como está, solo para leer ofertas. Un favorito corre bajo las reglas de seguridad de la página (algunas lo bloquean), no puede guardar correcciones ni mostrar un panel fiable, y mantener dos caminos duplica el riesgo de llenar mal. El núcleo lo comparte únicamente la extensión.
3. **Plataformas:** primero Greenhouse, Lever y Ashby (formularios públicos, estándar y sin sesión; la captura de Juan es Greenhouse). Para las fixtures y la medición, además, Workable, SmartRecruiters, Teamtailor y BambooHR. **Workday**: Fase 6 (varios pasos). **LinkedIn Easy Apply e Indeed Apply: fuera de alcance**: exigen sesión de la persona en un sitio cuyos términos restringen la automatización (Principio 3 y riesgo legal); para Indeed ya existe el botón «Postular en Indeed».
4. **Preguntas abiertas:** vacías por defecto, con «Redactar borrador» por pregunta (ver Fase 6). Es lo más seguro y aun así ahorra tiempo.
5. **Conexión del perfil:** copia local mínima con «Conectar» (ver Arquitectura).
