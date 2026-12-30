# Incidentes y lecciones

Registro corto de problemas que costaron tiempo, con su causa medida y cómo se resolvieron. Si vuelve a pasar algo parecido, empezar por aquí. Cada entrada: síntoma, causa, cómo se diagnosticó, arreglo, cómo reconocerlo si vuelve.

---

## 2026-11-27 · «Llenar con tu CV» no traía el titular (y el arreglo «no funcionaba»)

**Síntoma.** En «Your resume», «Llenar con tu CV» completaba nombre, contacto y ubicación pero dejaba vacío el titular; sin embargo, subiendo el mismo archivo por el flujo de validación el rol parecía estar. Tras arreglar el motor, volvió a pasar.

**Causas (eran tres, encadenadas).**
1. **El motor descartaba el titular.** La heurística de identidad aceptaba la línea bajo el nombre solo si medía ≤ 90 caracteres; el titular real («Semi Senior Product Designer | Estrategia de Producto | Design Systems | UX Research | Figma») mide 92. Ni la validación ni «Your resume» lo veían: el paso «Rol» de la validación ofrece *sugerencias* sacadas de los cargos de la experiencia, que parecían «el titular».
2. **El botón reutilizaba una lectura guardada.** Si había un CV leído y sin validar en el navegador, se usaba ese en vez de leer otra vez; una lectura hecha antes del arreglo nunca podía traer lo nuevo.
3. **El caché del servidor no se invalidó.** La huella del caché (`versionFor` en `lib/cache/results.ts`) incluye modelo, prompts, esquemas y `LOGIC_VERSION`, pero la lógica determinista NO está en la huella: se sube `LOGIC_VERSION` a mano y no se subió. El servidor seguía entregando la lectura vieja del mismo archivo.

Un hallazgo previo del mismo día: al llegar un CV leído **sin** las listas nuevas (`after[k].length` de `undefined`) la vista se rompía. Los datos guardados o en caché pueden ser de una versión anterior del esquema.

**Cómo se diagnosticó** (sirve de guía).
1. Mirar el último resultado guardado (`data/profile.json`): `header` sin `headline` → el problema estaba en la lectura, no en la vista.
2. Correr `heuristicIdentity` sobre el texto original (`sourceText` del mismo archivo): devolvía `headline: undefined` → medir la línea: 92 caracteres contra un tope de 90.
3. Tras el arreglo, la heurística ya devolvía el titular pero el botón no: revisar de dónde sale el CV que usa el botón (lectura guardada) y si el caché pudo devolver la vieja (versión sin subir).

**Arreglo.**
- `lib/cv/pipeline.ts`: el titular admite hasta 160 caracteres y no puede terminar en `.`, `:` o `;` (un párrafo no es un titular).
- `lib/profile/parse-client.ts` (`parseStoredCv`) y `components/cv/your-resume.tsx`: el botón vuelve a leer el archivo ya subido con la lógica actual; si el archivo ya no está, usa la lectura guardada; si no hay nada, pide el archivo.
- `lib/cv/merge.ts` y la vista normalizan lo leído con `cvSchema` y toleran listas ausentes.
- **Guarda automática** (`tests/logic-version.test.ts`): calcula una huella de lo que produce la lógica determinista sobre textos fijos y la compara con `GOLDEN`. Si la lógica cambia, la prueba falla hasta que se suban **a la vez** `LOGIC_VERSION` y `GOLDEN`. Verificado: alterar un número en el pipeline hace fallar la prueba.

**Reglas para que no vuelva a pasar.**
- Cambiaste la lógica de lectura (`lib/cv/*`, heurísticas, regex, topes) → sube `LOGIC_VERSION` en `lib/cache/results.ts` y actualiza `GOLDEN` (la prueba te lo exige).
- Todo código que consuma un CV guardado, en caché o leído por otra ruta debe pasarlo por `cvSchema` primero (los datos viejos no traen los campos nuevos) y usar `?? []` donde corresponda.
- Un arreglo de lectura se prueba con el **archivo real** de la persona (su `sourceText` y su primera línea), no solo con ejemplos inventados; y se prueba el camino completo (botón → servidor → caché), no solo la función.
- Un botón que «reutiliza lo ya leído» debe poder releer: lo guardado puede ser de una lógica anterior.
- Un estado local de un campo (como `TagsInput`) debe sincronizarse cuando el formulario cambia desde fuera (`form.reset`).

---

## 2026-11-29 · El workflow de sincronización dejó de arrancar («workflow file issue») por su bloque `concurrency`

**Síntoma.** Al añadir el trabajo de IA, todas las ejecuciones de `sync.yml` terminaban en «failure» a los ~50 s **sin crear ningún trabajo**, con el aviso «This run likely failed because of a workflow file issue». Las últimas buenas fueron a las 00:17 UTC; las primeras malas a las 03:15, con mi cambio. Quitar mi cambio NO lo arregló (el archivo quedó idéntico al que funcionaba), y la API no entregó ningún mensaje de error (`check-runs` vacío).

**Cómo se aisló.** (1) Otro workflow del mismo repositorio (el banco de pruebas) sí creaba su trabajo → no era GitHub caído ni el repositorio. (2) Una copia exacta de `sync.yml` con otro nombre y otro grupo **también** fallaba → era el contenido. (3) Dos variantes a la vez: una sin los pasos `actions/cache` (seguía fallando) y otra sin el bloque `concurrency:` (**funcionó**). El culpable era `concurrency: { group: sync-ofertas, cancel-in-progress: false }`. No se sabe por qué lo rechazó de pronto; el texto no cambió.

**Arreglo.** Se quitó el bloque. Era redundante: la exclusión mutua real la da el candado de la base de datos (`acquireLock`, con candado propio `sync-enrich` para la IA). Si dos ciclos coincidieran, el segundo se retira solo («Otra sincronización está en curso»).

**Costo.** Entre las 03:15 y la corrección el cron de GitHub no pudo arrancar el workflow (si algún ciclo automático cayó en ese rato, se perdió; las fuentes tienen cadencias de 3 a 12 h y se ponen al día solas).

**Lecciones.** (1) Un fallo sin trabajos ni mensaje se resuelve **aislando por variantes en paralelo**, no leyendo el archivo una y otra vez. (2) Revertir mi cambio y que siguiera fallando fue la pista de que la causa no era mi cambio. (3) No se intentó un validador externo (`npx @action-validator/cli`): descargar y ejecutar un paquete ajeno no estaba autorizado.

---

## 2026-11-28 (4) · Ashby y Workable llevaban 9 días sin leerse (12 tableros, entre ellos Addi, Nubank y Platzi)

**Síntoma.** Al mirar producción para decidir prioridades: las 12 empresas de Ashby y Workable tenían `last_status = «The operation was aborted due to timeout»` y `last_count = 0`, y su última lectura buena era del 19-nov. Sus ofertas seguían «activas» (Nubank 73, Addi 33, Toku 25…): datos de hace 9 días mostrados como vigentes. La sincronización figuraba como «success» en GitHub, porque un error por empresa no falla el trabajo (`12 con error` en el registro).

**Causa (CONFIRMADA el 28-nov-2026, 21:19 UTC).** Desde el 20-nov solo fallan esos dos proveedores y solo en GitHub Actions: desde el equipo de desarrollo responden en 0,05–0,3 s con el mismo identificador. Es el mismo patrón que Get on Board (cortafuegos contra IPs de centros de datos, que responde bien a `curl`), pero allí el síntoma era un 403 y aquí es una conexión que «cuelga» hasta agotar el tiempo. El reintento con `curl` solo cubría el 403. Descarté la tilde del User-Agent como causa de esto (se probó: con y sin tilde responden igual).

**Arreglo.** `fetchWithCurlFallback` también reintenta una vez con `curl` ante un tiempo agotado o una conexión cortada, y se aplica a Ashby y Workable. Forzando un timeout de 1 ms, `curl` devolvió las 31 ofertas de Addi. Si `curl` también falla se mantiene el error original. Misma identificación y mismo ritmo; solo cambia el cliente HTTP.

**Resultado.** En la sincronización de las 21:17 UTC los 12 tableros pasaron a «Leídas N; guardadas N» (Addi 31, Nubank 75, Platzi 11, Toku 25…): el reintento con `curl` ante un timeout era la corrección. (Cómo se comprobó:) Tras el próximo despliegue y la siguiente sincronización: `select ats, token, last_status, last_count from source_companies where ats in ('ashby','workable')` debe mostrar `ok` y conteos > 0. Si siguen en error, la hipótesis era falsa y hay que mirar el registro de Actions.

**Aviso nuevo (29-nov-2026).** `pnpm sync --check` (el paso «Revisar salud» del workflow) ahora lista las empresas cuya última lectura terminó en error y **falla** —con el correo de GitHub— si son ≥ 5 o ≥ 20 % de las activas (`failingCompanies`, `lib/sources/companies.ts`). Con una sola no falla (cerrar un tablero es normal). Hoy: 0 de 65. **Sigue pendiente:** las ofertas de una fuente que falla quedan «activas» indefinidamente; deberían caducar tras N días sin lectura.

---

## 2026-11-28 (3) · El User-Agent de las fuentes llevaba tildes y Magneto365 respondía 502

**Síntoma.** Al conectar Magneto365 con el lector de portales, `robots.txt` daba **502** de forma constante desde Node, aunque `curl` recibía 200. Por la regla «ante la duda, no se entra», el lector se detenía.

**Causa.** `SOURCE_HEADERS` (`lib/sources/types.ts`) enviaba `User-Agent: SoooshBot/0.1 (buscador de ofertas; lectura de APIs públicas)`, con «ú». Un valor de cabecera HTTP debe ser ASCII; el balanceador de Magneto (`awselb`) rechaza los bytes no ASCII con 502. Mi `curl` usó la misma frase sin tilde y por eso funcionaba: la diferencia se halló comparando una petición Node real contra `curl`, variando solo las cabeceras.

**Por qué lo generamos.** El texto se escribió en español, como todo, sin pensar que una cabecera no es texto de interfaz. Ninguna prueba lo detectaba porque las pruebas usan `fetch` simulado.

**Arreglo.** UA en ASCII («lectura de APIs publicas»). También en `app/api/geo/country/route.ts` («deteccion de pais»). Repetí la sonda de los 39 sitios que habían salido bloqueados: solo cambió Magneto (los 403 de Computrabajo, OCC, Tecnoempleo, Randstad… son reales).

**Efecto posible en otras fuentes.** Si alguna fuente en producción respondía 502/403 por esto, volverá a funcionar tras desplegar. No se verificó en producción.

**Regla.** Toda cabecera HTTP que enviemos es ASCII puro. Una prueba que compare los bytes de las cabeceras de `SOURCE_HEADERS` con `/^[\x20-\x7E]*$/` sería suficiente (pendiente, por pedido de Juan de dejar las pruebas para una fase posterior).

---

## 2026-11-28 (2) · Páginas en latin-1 o windows-1252 salían con «�» y una oferta cerrada se veía viva

**Síntoma.** Ninguno reportado: se detectó al comparar con `tools/page_decode.py` de ai-job-search-dev/ai-job-search (MIT). Un portal antiguo que sirve `charset=iso-8859-1` se descargaba y se leía siempre como UTF-8: cada tilde y la «ñ» salían como «�».

**Causa.** `fetch-url.ts` (oferta por enlace), `liveness.ts` (revisión de «Mis ofertas») y `portals/portal.ts` (portales con JSON-LD) llamaban a `new TextDecoder()` o `res.text()` sin mirar el `charset`. Efectos: texto roto para la IA y el extractor, y, lo más serio, en `liveness.ts` la frase «ya no **está** disponible» no coincidía con `CLOSED_TEXT` (`est[aá]`), así que una oferta cerrada seguía figurando viva.

**Por qué lo generamos.** Se asumió UTF-8 porque todas las páginas de prueba lo eran (fixtures propios y sitios modernos). Nadie probó una página con otra codificación.

**Arreglo.** `lib/offer/decode.ts` (`decodePage`): primero UTF-8 estricto (un sitio que declara latin-1 pero sirve UTF-8 es común); si no es válido, el `charset` de la cabecera, luego `<meta charset>` o `http-equiv` en los primeros 1024 bytes, y UTF-16 por su marca de orden de bytes. Solo se aceptan códecs de una lista cerrada (windows-125x, ISO-8859-x, KOI8, japonés, coreano, chino); `utf-7` y etiquetas desconocidas se ignoran y no lanza nunca. Las tres rutas usan esa función. `tests/offer-decode.test.ts` (11 pruebas): sin la corrección fallan 6 y la de oferta cerrada en latin-1.

**Límite.** `lib/offer/short-links.ts`, `personio.ts` y `robots.ts` siguen con `res.text()`: leen XML, robots.txt o solo cabeceras de enlaces cortos, donde la codificación no afecta. Si algún día importa, se cambian.

**Regla.** Todo HTML descargado de internet se decodifica con `decodePage`, nunca con `TextDecoder()` ni `res.text()`.

---

## 2026-11-28 · Ofertas distintas se omitían por «duplicadas»: «C++», «C#» y «C» tenían la misma clave

**Síntoma.** Ninguno visible: se detectó al comparar nuestro código con `tools/job_key.py` de ai-job-search-dev/ai-job-search (MIT), que resolvió el mismo problema. No hay ofertas perdidas confirmadas en producción (no se revisó la base).

**Causa.** `dedupeKey` (`lib/sources/normalize.ts`) quitaba todo lo que no fuera `a-z0-9`, incluidos `+` y `#`: «Desarrollador C++», «Desarrollador C#» y «Desarrollador C» de una misma empresa y país daban `desarrollador c|acme|co`. `ingest` (`lib/sources/ingest.ts`) omite una oferta nueva si OTRA fuente ya tiene una activa con la misma clave, así que el «C#» de una fuente se descartaba por el «C++» de otra.

**Por qué lo generamos.** La clave se diseñó el 19-nov-2026 para que la MISMA oferta de dos fuentes coincidiera aunque cambiaran tildes, mayúsculas y signos («Ingeniero de Datos (Sr.)» ≈ «INGENIERO DE DATOS Sr», «Acme S.A.» ≈ «acme s a»). Para eso se borró todo lo que no fuera letra o número, y las pruebas de entonces usaron títulos en español sin símbolos. Nunca se preguntó qué signos CAMBIAN el puesto: en un buscador de tecnología, «+» y «#» son parte del nombre del lenguaje. Faltó una prueba de la propiedad inversa: «dos títulos distintos no pueden dar la misma clave». Normalizar para unir y distinguir para separar son dos requisitos, y solo se probó el primero.

**Cómo se diagnosticó.** Se ejecutó la función real con los tres títulos (una reimplementación aparte no basta: se confirmó con `dedupeKey` importada) y se leyó `ingest` para ver qué hace con la coincidencia. Después se escribió la prueba de punta a punta y se comprobó que FALLA sin la corrección.

**Arreglo.** `+` → «plus» y `#` → «sharp» antes de quitar los signos. «Node.js» y «Node» ya se distinguían por el «js»; «UX/UI» y «UX UI» siguen siendo lo mismo. Las claves de títulos sin `+` ni `#` no cambian (hay una prueba), así que las filas guardadas se siguen reconociendo. `tests/sources-dedupe.test.ts` incluye una versión de `jobs` para PGlite con todas las columnas de `ingest` (el vector, como texto).

**Efecto en filas existentes.** Cada sincronización reescribe `dedupe_key` (`onConflictDoUpdate`), así que las filas con `+` o `#` toman la clave nueva en su próxima sincronización. Hasta entonces, una oferta genuinamente duplicada con esos signos podría entrar una vez más desde otra fuente.

**Regla.** Una clave de duplicados debe distinguir todo lo que cambia el puesto (`+`, `#`, `.NET`…). Si un título normalizado puede quedar igual para dos puestos distintos, el error es silencioso: la oferta simplemente no aparece.

---

## 2026-11-27 (2) · Educación y certificaciones salían vacías: encabezado combinado

**Síntoma.** «Your resume» mostraba Educación vacía y no aparecían certificaciones, con un CV que tiene la sección «EDUCACIÓN Y CERTIFICACIONES» (universidad y 9 certificaciones).

**Causa.** `headingKind` solo conocía encabezados de UN tema («Educación», «Certificaciones»). «EDUCACIÓN Y CERTIFICACIONES» no coincidía con ninguno, así que todo su contenido se pegó a la sección anterior (Habilidades). Además, aun reconocido: (a) el título del estudio y su universidad iban en líneas separadas y se leían como dos estudios, el primero sin institución (se descartaba); (b) en las certificaciones, los guiones de «Jun 2026 – Ago 2026» y de «Certificate – UX Design» se tomaban como separadores y partían fechas y títulos; (c) la descripción del voluntariado (un párrafo sin viñeta) se perdía.

**Cómo se diagnosticó.** Con el texto original del mismo archivo (`sourceText` en `data/profile.json`): listar los encabezados que sí se reconocen (`splitSections`) y ver en cuál terminaba el bloque. No hizo falta IA ni el navegador.

**Arreglo.**
- `lib/cv/sections.ts`: encabezados combinados (es/en) se reconocen como estudios (`COMBINED_EDUCATION`, `isCombinedEducationTitle`).
- `lib/cv/extras.ts` (`splitEducationAndCertifications`) y `lib/cv/pipeline.ts` (`educationAndCertificationText`): una sección combinada se reparte línea por línea; certificado, curso, diplomado, bootcamp, plataforma de cursos → certificaciones (los diplomados cuentan como certificación, a pedido de Juan); lo demás → estudios.
- `lib/cv/heads.ts` (`splitEducation`): un título sin institución ni año espera a su institución de la línea siguiente.
- `lib/cv/extras.ts` (`piece`): la barra `|` es el separador principal; el rango de fechas se extrae antes de partir; «Feb 2026», «2024» y «En curso» como parte suelta son la fecha. El voluntariado conserva su descripción como viñeta.
- `LOGIC_VERSION` = 9 y la guarda (`tests/logic-version.test.ts`) ahora incluye este caso real: **la guarda anterior no lo habría detectado** porque sus textos de muestra no tenían un encabezado combinado.

**Regla nueva.** Cada vez que un CV real revele un caso que la lógica no leía, ese fragmento se agrega a `tests/logic-version.test.ts` y a una prueba propia (`tests/cv-extras.test.ts`, fragmento real de Juan). Si la guarda no falla al cambiar la lógica, sus muestras no cubren el caso.

---

## 2026-11-20 · El buscador se quedaba cargando para siempre

**Síntoma.** `/ofertas` cargaba bien la primera vez; al recargar, el cargador giraba sin fin y nunca aparecían ofertas. Reiniciar `pnpm dev` ayudaba solo un momento. Las peticiones a la API (`/api/search`, `/api/jobs/count`) no respondían nunca (ni éxito ni error), mientras la portada `/` sí respondía.

**Causa.** `postgres.js` envía por defecto hasta 100 consultas encadenadas por la misma conexión (*pipelining*, opción `max_pipeline`). El **pooler de transacciones de Supabase (puerto 6543)** deja colgadas las consultas encadenadas. La página dispara varias peticiones a la vez (búsqueda, contador, tendencias), así que se encadenaban y se atascaban. No era lento el SQL (la búsqueda tarda 3 ms en la base) ni estaban atascadas las sesiones de Postgres.

**Cómo se diagnosticó** (en este orden; sirve de guía):
1. Servidor sano: `curl localhost:3000/` respondía en 0,3 s; `/api/jobs/count` se colgaba → el problema estaba en la ruta de la base, no en el servidor ni en el CPU.
2. Consultas lentas descartadas: `explain analyze` de la búsqueda (3 ms) y de las tendencias (0,2 ms).
3. Reproducido **fuera de la app** con un guion de `postgres.js`: 8 consultas simultáneas por el puerto 6543 → respuestas 2/8, luego 3/8, luego 0/8; el mismo guion por el puerto 5432 (modo sesión) → 8/8. Eso aisló el pooler.
4. Hipótesis descartada: «sesiones atascadas en Postgres». Se vieron 3 sesiones `active` / `ClientRead`, pero la limpieza con `pg_terminate_backend` no encontró ninguna después y el problema seguía; los registros `supavisor_logs` mostraron clientes autenticados con consultas sin respuesta.
5. Hipótesis descartada: «recrear el pool tras un fallo». Daba 48/48 en rondas de 8, pero bajo 10 peticiones simultáneas a la app respondía 502 en 5 de 10.
6. Causa confirmada: variar `max_pipeline`. Con 10 consultas simultáneas por ronda: valor por defecto (100) → **5 de 80**; `max_pipeline: 1` → **80 de 80** (en la app, 10 búsquedas simultáneas responden en 0,8–1,8 s). Ver `docs/BENCHMARKS.md`.

**Arreglo** (commits `e239f88`, `76352fc`).
- `lib/db/index.ts`: `max_pipeline: 1` (una consulta en vuelo por conexión). Es la corrección de fondo; no cambia el puerto ni `.env.local`.
- `lib/db/resilient.ts` (`withDb`): las lecturas de la búsqueda, el contador, las tendencias y la ficha tienen límite de 4 s y, si se atascan, descartan las conexiones (`resetDb`) y reintentan una vez. Red de seguridad, no solución: sola no bastaba.
- Buscador: espera máxima de 20 s y mensaje con «Reintentar» en vez de cargador infinito.
- `GET /api/db/health`: sondeo corto y contadores desde que arrancó el servidor (`timeouts`, `resets`, `recovered`, `failed`, `lastResetAt`).

**Si vuelve a pasar.**
- Abrir `http://localhost:3000/api/db/health`. `resets` en 0 = la conexión está sana. Si sube, algo vuelve a atascar la base: revisar si se añadió código que use la base desde fuera de `getDb()` (otro cliente `postgres` sin `max_pipeline: 1`) o si Supabase cambió el pooler.
- Reproducir fuera de la app con 8–10 consultas simultáneas por el puerto 6543 y comparar con el 5432 (paso 3 de arriba).
- Cualquier cliente nuevo de `postgres.js` contra el 6543 (scripts, tareas) debe llevar `prepare: false` **y** `max_pipeline: 1`.

**Lo que no se sabe.** Por qué empezó ese día con el mismo código (los registros de Postgres muestran los primeros cortes de conexión hacia las 10:00 hora de Colombia). Es probable un cambio del lado del pooler de Supabase. No se creó ningún cron de limpieza: la limpieza de sesiones no encontró nada que terminar y no habría arreglado el problema.

## 5-dic-2026 — Correos de «Sincronizar ofertas: Some jobs were not successful» (Workday)

**Qué se veía.** Desde el 1-dic-2026 casi 3 de cada 5 corridas del workflow `Sincronizar ofertas` terminaban en rojo (24 fallidas, 8 canceladas y 7 buenas de las últimas 40) y GitHub mandaba un correo por cada una. El paso que fallaba era siempre `Revisar salud` (`pnpm sync --check`): «✗ ALERTA Empresas con error: 22 de 161», todas de Workday («The operation was aborted due to timeout»). Varias corridas se cancelaban a los 45 min: el paso `Leer fuentes` tardó 2.653 s.

**Causa** (dos cosas encadenadas).
1. **Workday limita las lecturas por dirección** (respuesta 429). Medido desde un runner de GitHub el 5-dic-2026: 3 de 4 tableros respondieron 429 con `curl` en menos de 0,1 s; con `fetch` de Node, 2 de 4. Desde la Mac de Juan, los mismos tableros dan 200 en ~1 s. Es una limitación por IP/ritmo de la dirección compartida del runner, no un cambio en los tableros.
2. **Un error de nuestro código convertía ese «espera» en «tiempo agotado»**: el adaptador de Workday creaba UN `AbortSignal.timeout(30 s)` por petición y `withRetry` esperaba 10 s y 30 s antes de reintentar; al llegar el reintento la señal ya había vencido y se abortaba al instante («The operation was aborted due to timeout»). Cada tablero limitado tardaba ~2 min y quedaba anotado como `Error`; 22 `Error` (≥ 20 %) hacen fallar la revisión de salud y mandan el correo. Con ~26 tableros de Workday esos minutos agotaban los 45 min del trabajo.

**Arreglo.**
- `lib/sources/types.ts`: `withAttemptTimeout` (un plazo NUEVO por intento), `RATE_LIMITED` / `isRateLimited`.
- `lib/sources/adapters/workday.ts`: plazo por intento y esperas de reintento más cortas (8 s y 20 s); un 429 que no se levanta lanza «Workday limitó la lectura (429)».
- `lib/sources/sync.ts`: ese error se anota como **«Limitada: …»** (no «Error: …») y NO cuenta para la alerta de empresas con error; pausa de 6 s entre tableros de Workday; tras **3 tableros seguidos limitados** se deja el resto de Workday para la próxima lectura (así la fase no tarda decenas de minutos).
- `lib/sources/companies.ts` / `scripts/sync.mjs`: `failingCompanies` devuelve también `limited` y la revisión de salud lo muestra («⚠ Empresas que pidieron esperar») sin hacer fallar el trabajo.
- Los 22 tableros que estaban en «Error» se pasaron a «Limitada: pendiente de relectura» para que la próxima revisión no falle por el estado viejo.

**Lo que no se sabe.** Cuánto durará el límite de Workday para la IP del runner ni si habrá tableros que casi nunca se alcancen (se verá en «⚠ Empresas que pidieron esperar»). Si pasa de unos días, opciones: leer Workday solo una vez al día, repartir los tableros por corrida o leerlos desde la Mac de Juan (`runner: home`).

**Segunda parte (mismo día).** Además se quitó el `schedule` de `sync.yml` (dejaba dos disparadores por ciclo: `pg_cron` más el calendario de GitHub, unas 10 corridas al día y el doble de correos cuando fallaba). Queda solo `pg_cron` → `workflow_dispatch`.

## 30-dic-2026 — Magneto365 y Chiletrabajos en 0 desde el 29-dic; alerta de salud en rojo 2,5 días

**Síntoma.** «Ayer solo me aparecían 5 ofertas en el inicio cuando debían ser 40». Las corridas de «Sincronizar ofertas» llevaban 10 seguidas en rojo (desde el 28-dic 06:17 UTC).

**Medido (Supabase, 30-dic).** La ingesta general SÍ corría (≈131 ofertas activas nuevas el 29-dic), pero de ellas solo ≈32 eran visibles para Colombia (el resto, Chile/México/España, se filtra bien por región) y llegaban en 4 tandas (cada 6 h, `pg_cron` `17 */6`). Magneto365 (portal colombiano) pasó de 170–200 ofertas/día (16–18-dic) a 0 y Chiletrabajos igual.

**Causa (dos cosas).**
1. **Una sola oferta con datos raros tiraba la lectura de la fuente completa.** `externalToDraft` llama `offerSchema.parse`, que rechaza `yearsExperience > 50` y elementos vacíos en las listas. Una oferta con «más de 60 años de trayectoria» (edad de la empresa, no requisito) o un `niceToHave` vacío (Ashby) lanzaba una excepción que `run()` atrapaba para TODA la fuente: «leídas 100, guardadas 0».
2. **La revisión de salud fallaba por tableros que ya no existen** («No existe la empresa «clidrive» en Personio»…): 10 empresas con `Error` (≥ 5 = alerta) para siempre, así que el paso «Revisar salud» salía en rojo en cada ciclo y tapaba los fallos reales.

**Arreglo.**
- `lib/sources/sections.ts`: `yearsFrom` ignora cifras > 30 años.
- `lib/sources/normalize.ts`: se sanean listas (vacías, > 300 caracteres) y años antes de validar.
- `lib/sources/sync.ts`: una oferta inválida se descarta y se cuenta (`invalid`, `invalidSample`), jamás tira las demás; `schedule.ts` lo muestra como «⚠ … descartadas por datos inválidos». Un tablero inexistente queda como «Sin tablero: …» y no cuenta para la alerta.
- `app/api/db/health/route.ts` (pública): caché de 10 s para que no se pueda agotar el pooler repitiendo la llamada.
- Prueba de regresión: `tests/ingest-bad-data.test.ts`.

**Verificado en producción.** Lectura manual con el código corregido: Chiletrabajos 89 nuevas (antes 0 con error), Magneto365 85 nuevas (antes 0 con error).

**Pendiente / riesgos conocidos.** (a) Un solo disparador (`pg_cron` + token `github_dispatch_token` en Vault): si el token vence no hay corridas ni aviso. (b) El límite de peticiones de `/api/*` vive en memoria de cada instancia de Vercel: no es una cuota real con varias instancias. (c) Para quien busca desde Colombia entran ≈30 ofertas tech al día, concentradas en 2 tandas: para tener ≈40 al día hay que sumar fuentes colombianas o subir la frecuencia.
