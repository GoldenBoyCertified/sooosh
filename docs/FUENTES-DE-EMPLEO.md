# Fuentes de empleo para Colombia, Chile y Argentina (investigación del 19-nov-2026)

Objetivo: que Sooosh funcione como un «puerto» al que se conectan fuentes verificadas de ofertas (adaptadores), con muchas más ofertas que las cargadas a mano. Criterio: **solo fuentes con API o feed público y términos que lo permitan**; nada de rastrear sitios que no lo autorizan.

Leyenda de confianza: **Probado** = lo llamé yo hoy y devolvió datos · **Docs** = lo dice la documentación oficial que leí · **Sin verificar** = no pude confirmarlo (se indica qué falta).

## A. Se pueden usar ya (API pública, sin clave)

| Fuente | Cobertura | Acceso | Confianza |
|---|---|---|---|
| **Get on Board** (`/api/v0/search/jobs`) | 979 ofertas: Chile 499, remotas 386, Colombia 35, Perú 32, México 25, Uruguay 9, Argentina 8 | JSON sin clave: país(es), modalidad, seniority, salario, tags, fecha, enlace público. Se pagina con `per_page=100` (10 páginas). El filtro `country` no filtra: se filtra localmente por `countries` | **Probado** (términos no leídos: la página de términos dio 404; su `robots.txt` bloquea a bots de entrenamiento de IA con «ai-train=no, use=reference»; conviene pedir permiso) |
| **Greenhouse** (`boards-api.greenhouse.io/v1/boards/{token}/jobs`) | Por empresa. Probado: **Cabify** 46 ofertas (23 en Bogotá/Santiago), **Clara** 140 (39 en CO/AR/MX/BR), Bold 1, Okta 366 (0 en la región) | JSON sin clave, sin búsqueda ni filtros | **Probado** |
| **Lever** (`api.lever.co/v0/postings/{sitio}`) | Probado: **Despegar** 111 (38 en Argentina), **Fintual** 4 (3 en Chile), Kavak 5 | JSON sin clave, con filtros `location`, `team`, `commitment` | **Probado** |
| **Ashby** (`api.ashbyhq.com/posting-api/job-board/{nombre}`) | Probado: **Addi** 33 (32 en Colombia), **Mural** 12 (5 en Argentina remoto), Belvo 3 | JSON sin clave | **Probado** |
| **Workable, Recruitee, Personio, SmartRecruiters** | Por empresa | Recruitee `…recruitee.com/api/offers`, Workable `apply.workable.com/api/v1/widget/accounts/{x}`, Personio XML | **Docs** de terceros ([fantastic.jobs](https://fantastic.jobs/article/ats-with-api)); no probado |

Los tokens de empresa no se adivinan bien: de ~100 intentos solo 15 tableros existían. Hace falta un **directorio de empresas** (ver «Descubrimiento»).

## B. Remotas internacionales con API gratuita (con condiciones)

| Fuente | Qué da | Condiciones leídas | Confianza |
|---|---|---|---|
| **Himalayas** (`/jobs/api/search`) | Filtro `country` (ISO: CO, AR, CL), excluye o incluye remotas «worldwide», salario, huso horario | Sin clave o con clave gratis (60 pet./min). Mostrar el enlace de postulación tal cual y la fuente; **no pasar las ofertas a otros agregadores**; quitar las vencidas; mostrarlas solo en sitios propios | **Docs** |
| **Jobicy** (`/api/jobs`) | Remotas, `geo` por país (Argentina está; Colombia y Chile no aparecen en su lista) | 1 pet./s; solo últimas 7 días; atribución; los enlaces de postulación quedan en Jobicy; se puede guardar, marcando las cerradas | **Docs** |
| **Remotive** (`/api/remote-jobs`) | Remotas; hay ofertas «LATAM» | Máx. ~4 pet./día, con 24 h de retraso; atribución; **mostrar ofertas para captar registros es violación** (relevante cuando haya cuentas) | **Docs** |

## C. Sin API pública (no conectarse por rastreo)

| Fuente | Qué encontré | Decisión |
|---|---|---|
| **Computrabajo** (CO, CL, AR) | Sin API oficial; solo scrapers de terceros ([Apify](https://apify.com/santamaria-automations/computrabajo-scraper)). No pude leer su `robots.txt` ni sus términos | No rastrear. Pedir un feed de socio |
| **elempleo.com** (CO) | `robots.txt` **prohíbe** `/colombia/JobOffers/` y bloquea los bots de *jooble*, *linkedin* y *neuvoo*; sus términos limitan el uso a personal y no comercial | No usar |
| **Bumeran / Zonajobs** (AR), **Laborum** (CL) | Misma plataforma (Navent). Sin API pública; `robots.txt` permite las ofertas y publica un sitemap de avisos, pero los scrapers usan su JSON interno. Términos no leídos | No rastrear. Pedir un feed |
| **Trabajando.cl, Chiletrabajos.cl** (CL) | `robots.txt` no bloquea las ofertas; sin API; términos no leídos | No rastrear sin permiso |
| **Servicio Público de Empleo** (CO) | Publica estadísticas (DataEmpleo) y el buscador integra vacantes de muchos prestadores; sin API ni datos abiertos de vacantes hallados; su `robots.txt` no se pudo leer (error de certificado) | Escribir al SPE |
| **BNE / SENCE** (CL) | Conectada a portales municipales; sin API hallada; `robots.txt` permite las ofertas; su «SABE» mide bolsas privadas. Contacto `soporte@bne.cl` | Escribir a SENCE |
| **Portal Empleo** (AR, Ministerio de Capital Humano) | ~400 vacantes; sin datos abiertos hallados | Escribir al Ministerio |
| **Torre** | API de profesionales y empresas en beta privada | Pedir acceso |
| **Jooble** | Requiere clave; elempleo lo bloquea | Descartado por la regla «sin claves» |
| **Indeed, LinkedIn** | Ver análisis anterior (sin API pública / términos) | Solo entrada manual |

## Descubrimiento de empresas (cómo crece el directorio)
1. Al cargar una oferta a mano con un enlace de `boards.greenhouse.io/<token>`, `jobs.lever.co/<sitio>` o `jobs.ashbyhq.com/<nombre>`, el sistema **registra el tablero entero** de esa empresa.
2. Lista curada de empresas LATAM (fintech, retail, tech) que Juan va agregando.
3. Empresas que conectan su propio tablero (autoservicio, más adelante).

## Mediciones propias
- Get on Board: 979 ofertas leídas en 10 páginas de 100 (≈ 12 s con 1,2 s de pausa).
- Encaje con el CV: **7,6 ms por oferta** (1 000 ofertas sintéticas contra el CV real = 7,6 s). Por eso el orden por encaje se calcula solo sobre las ~100–200 mejores candidatas tras filtrar por región y por texto/significado, no sobre todas.

---

# Ampliación del 28-nov-2026: México, Colombia, España y el resto de Latinoamérica

Pedida por Juan: todos los portales posibles, con foco en **México, Colombia y España**. Se midieron **126 sitios** (≈ 25 de MX/CO/ES, el resto de 18 países y fuentes remotas) con el lector de `robots.txt` y de sitemaps que ya usa Sooosh (`lib/sources/portals/*`), con nuestra identidad `SoooshBot` y pausas de 1,5 s (3 a 4 peticiones por sitio). Datos crudos: `docs/fuentes-sondeo-2026-11-28.json`; script: `docs/fuentes-sondeo-2026-11-28.probe.mjs.txt` (renombrado para que no se ejecute solo; copiarlo a `.mjs` y poner la lista de sitios en `sites.json`).

**Qué mide y qué NO mide.** Por sitio: (1) ¿se puede leer su `robots.txt`?, (2) ¿permite lo que pedimos?, (3) ¿tiene sitemap con ofertas?, (4) ¿una página de oferta trae JSON-LD `JobPosting` completo? Eso dice si **técnicamente** cabe en nuestro lector de portales. **No dice si tenemos permiso**: un `robots.txt` abierto no autoriza reutilizar el contenido. Los términos de uso solo se leyeron para tres sitios (abajo). Limitaciones: una página de ejemplo por sitio (la sonda a veces eligió un blog o una categoría; donde pasó, se repitió a mano con una oferta real), y algunos `robots.txt` responden distinto según el momento (OCC y Magneto dieron resultados distintos entre dos pasadas; se anota la lectura repetida).

## 1. Leíbles hoy con nuestro lector (robots abierto + sitemap + JSON-LD completo)

| País | Portal | Ofertas en sitemap | Verificado | Permiso / términos |
|---|---|---|---|---|
| **CO** | **Magneto365** (3.º en tráfico de Colombia) | **38.681** URLs, todas con fecha de hoy | `robots.txt` permite todo salvo `/*?` y `/manager`, **invita a bots de IA** y publica `llms.txt`; la oferta trae JobPosting con título, fecha, vigencia, empresa, lugar, tipo y descripción | Los términos de uso **no se pudieron aislar** (la página legal que se obtuvo era la política de datos). **Pedir confirmación por escrito antes de leer.** |
| **ES** | **Infoempleo** | **8.807** activas | JobPosting completo (incluye `validThrough`); `robots.txt` solo prohíbe filtros | Su aviso legal **prohíbe** reproducir los contenidos y obtenerlos por medios distintos a los que ofrece, y el uso comercial, **sin autorización**. **No leer sin permiso.** |
| **ES** | **Jobtoday** (hostelería y turnos) | **34.791** (país `es`) | JobPosting con fecha, vigencia y lugar | Sus términos prohíben «apropiarse de los datos de la plataforma para beneficio comercial propio». **Consultar.** |
| **ES** | **Manfred** (tecnología) | 22 | JobPosting con salario | Términos no leídos. Pocas ofertas |
| **ES** | **Domestika** (creativos) | 265 | JobPosting con fecha y lugar | Términos no leídos |
| PE | **Laborum PE** | ≥ 49.999 | JobPosting completo | Términos no leídos |
| CL | **Trabajando.cl** | 11.612 | JobPosting completo | Términos no leídos |
| UY | **Gallito Trabajo** | 860 | JobPosting completo | Términos no leídos |

## 2. `robots.txt` abierto pero sin datos estructurados

Familia **Navent**: Bumeran (MX, CO, AR, PE, BO), Zonajobs, Laborum CL, Multitrabajos (EC), Konzerta (PA). `robots.txt` permite las ofertas y publica sitemap (Bumeran MX: 5.801 avisos), pero la página de oferta **no trae JSON-LD ni microdatos** (comprobado en una oferta real de Bumeran MX). Leerlos exige un extractor HTML por sitio, frágil. Otros en esta situación: Vagas.com y Catho (BR), Buscojobs (UY, PY), Empleos.net y Vacantes.com (MX).

## 3. Bloquean a nuestro identificador (no se entra, por regla)

`robots.txt` responde **403** a `SoooshBot` (repetido): **Computrabajo en todos los países**, **OCC Mundial** (MX), **Tecnoempleo** y **Randstad** (ES), Jobrapido, Adzuna (el sitio; su API es otra cosa), Glassdoor, Jobatus y Empléate (SEPE) no respondieron. Nunca fingimos ser un navegador, así que quedan fuera.

## 4. Prohíben las ofertas o no son leíbles por este método

Jobrapido (`/job/*`), **elempleo** (`/colombia/JobOffers/` y términos ya leídos el 19-nov), Indeed (sin sitemap legible; términos), LinkedIn, Jooble y Talent.com (sitemaps solo `.gz` o sin ofertas).

## 5. APIs y datos oficiales (lo más sólido a largo plazo)

| Fuente | Estado | Siguiente paso |
|---|---|---|
| **InfoJobs API** (ES) | Existe API oficial con búsqueda de ofertas, candidaturas y CV; hay que registrar una aplicación con una cuenta de InfoJobs. Condiciones de uso **no leídas** | Registrar la app y leer las condiciones: ¿se pueden guardar y mostrar sus ofertas? |
| **Adzuna API** (MX, quizá ES) | Clave gratuita (`app_id` + `app_key`); código `mx` confirmado en documentación de terceros; **España no confirmada**; sus términos no se leyeron | Pedir clave y consultar `/jobs/mx/search`; verificar país y condiciones. Requiere una clave (decisión de Juan) |
| **Jooble API** | Requiere clave; ya descartado el 19-nov | — |
| **Servicio Público de Empleo** (CO) | Por la **Ley 1636 de 2013** los empleadores deben registrar vacantes; ≈ 265.000 vacantes; su sitio institucional es WordPress y el buscador (`buscadordeempleo.gov.co`) es una aplicación de JavaScript. **No hallé API ni datos abiertos de vacantes** | Escribir al SPE y a MinTrabajo pidiendo un feed (hay norma de estructura de datos: Resolución 0029 de 2015) |
| **SEPE / Empléate** (ES) | Existe una **solicitud ciudadana** en datos.gob.es para publicar las ofertas como datos abiertos; no confirmé que esté publicada. Su `robots.txt` no respondió | Revisar el catálogo de datos abiertos del SEPE |
| **Servicio Nacional de Empleo** (MX) | Sin API; el único conjunto de datos hallado es estatal y de 2018. Hubo una filtración en 2024 (cuidado) | Escribir a la STPS |
| **EURES** (UE) | Portal europeo; sitemap sin ofertas por URL; API solo para miembros | Consultar acceso |

## 6. Lectura por país

- **Colombia** (mejor posición): **Magneto365** es la fuente grande y técnicamente más limpia; falta el permiso. Computrabajo y elempleo están fuera. El **Servicio Público de Empleo** sería la fuente oficial y más legítima si entregan un feed.
- **España**: Infoempleo y Jobtoday son técnicamente excelentes pero sus términos exigen autorización; **InfoJobs tiene API oficial** (camino más sano); Tecnoempleo y Randstad bloquean; hay nicho útil en Manfred (tecnología) y Domestika (creativos).
- **México** (la más difícil): **OCC y Computrabajo bloquean**, Indeed y LinkedIn no, Bumeran MX no trae datos estructurados. Camino realista: **Adzuna API (`mx`)**, Get on Board (ya conectada, ~25 ofertas MX), ATS por empresa (Greenhouse, Lever, Ashby) y, si lo aprueba Juan, un extractor HTML para Bumeran MX.
- **Resto**: Laborum PE (≥ 50 mil), Trabajando.cl y Gallito UY son leíbles; la familia Navent necesita extractor propio.

## 7. Decisión pendiente de Juan

No se agregó ningún portal al código. Antes de hacerlo hay que decidir, por fuente, entre **pedir permiso por escrito** (Magneto, Infoempleo, Jobtoday, Laborum, Trabajando.cl, Gallito, SPE) y **usar APIs oficiales** (InfoJobs, Adzuna). Leer sin permiso un sitio cuyos términos lo limitan es un riesgo legal del producto, aunque el `robots.txt` lo deje pasar.

## 8. Actualización del mismo día: Magneto365 conectada y correcciones a la medición

- **Magneto365 está en el código** (`MAGNETO` en `lib/sources/portals/portal.ts`, migración `0022_source_magneto.sql`, ficha en `status.ts`). Corrida real de prueba con la función de producción: 38.681 avisos en el sitemap y 3 ofertas leídas con país `CO`, familia de cargo y fecha de hoy. Solo trae cargos de tecnología (como Chiletrabajos y Trabajando.cl); para traer todos los cargos hay que cambiar `onlyTech` en `sync.ts` (decisión de producto). **Todavía no está desplegada ni activa en producción**: falta aplicar la migración en Supabase y subir el código.
- **Juan informó** (28-nov-2026) que los portales con los que habló le dieron libertad de consumir sus ofertas por medios tecnológicos. Esta ficha no registra cuáles ni por escrito; conviene anotar aquí, por portal, quién lo confirmó y cuándo. Aun con permiso, el lector mantiene sus reglas: respeta `robots.txt`, se identifica como SoooshBot y se detiene ante 401/403/429/5xx; no finge ser un navegador.
- **Corrección a la medición.** El primer sondeo marcó a Magneto como bloqueada por un error nuestro (UA con tilde, ver `docs/INCIDENTES.md`). Repetido el sondeo de los 39 sitios «bloqueados», **solo Magneto cambió**. Los demás 403 son reales (Computrabajo en todos los países, OCC, Tecnoempleo, Randstad, Jobrapido, Glassdoor, Adzuna, Neuvoo, Trabajos.com MX…): esos portales **nos rechazan** aunque Juan tenga su visto bueno; la salida es que nos habiliten (lista blanca del identificador SoooshBot o un feed), no esquivarlo.
- **Sitios oficiales con certificado mal armado:** `serviciodeempleo.gov.co` y `buscadordeempleo.gov.co` envían una cadena de certificados incompleta (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`): navegadores y `curl` la toleran, Node no. **No se desactiva la verificación TLS.** Opciones: avisarles del certificado, o añadir su certificado intermedio como confianza explícita (decisión de seguridad de Juan). `empleate.gob.es` no responde (tiempo de conexión agotado).

## 9. Infoempleo (España) conectada, y qué se aprendió al hacerlo (28-nov-2026)

- **Autorización**: Juan informó el 28-nov-2026 que Infoempleo le dio permiso. Su aviso legal exigía autorización escrita para reproducir contenidos; conviene archivar el mensaje en `docs/`.
- **Qué entra**: `INFOEMPLEO` en `lib/sources/portals/portal.ts` (sitemap `sitemap-ofertas-activas.xml`, ~8.800 avisos; JSON-LD completo). Solo tecnología, como los demás portales. Migración `0024_source_infoempleo.sql`.
- **Tres problemas de calidad encontrados con una muestra aleatoria de 12 ofertas reales, y arreglados** (afectan a todas las fuentes):
  1. **Reclutamiento internacional**: «10 plazas para fisioterapeutas en Alemania» trae las 50 provincias españolas como lugar. Ahora, si el título nombra un país que no atendemos y ninguno que sí, el lector descarta la oferta (`namesForeignCountry`, `lib/jobs/geo.ts`).
  2. **Ciudades homónimas**: «Marchamalo, Guadalajara, ES» se clasificaba también como México. Ahora el país que declara la fuente manda sobre las ciudades inferidas del texto (`externalToDraft`).
  3. **País por defecto**: cada portal declara su país (`PortalConfig.country`) para no adivinarlo del texto cuando la oferta no trae lugar.
- **Límite**: la muestra fue de 12 ofertas de ~8.800; no se midió la tasa real de errores de clasificación.

## 10. Empresas de Colombia (neobancos, tecnología, startups) por tablero de ATS (28-nov-2026)

Pedido de Juan: seguir sumando ofertas con datos estructurados de empresas colombianas. Método: ~250 empresas del ecosistema colombiano y de multinacionales que contratan allí; para cada una, sus posibles nombres probados contra las APIs públicas de Greenhouse, Lever, Ashby, Workable, Recruitee y SmartRecruiters (1 petición cada 450 ms por proveedor); los 121 tableros que existen se pasaron por **nuestros adaptadores reales y `externalToDraft`** para contar ofertas que sí atendemos. Datos: `docs/fuentes-empresas-2026-11-28.json`.

**Resultado, sin adornos:** 121 tableros existen, 75 eran nuevos y **solo 6 tienen ofertas en Colombia** (Experian 11, Cobre 2, Cloudflare 2, Tether 2, Yuno 1, Simetrik 1). 45 de los 75 no tienen ninguna oferta atendible. **Se registraron 13 empresas** con ≥ 1 oferta en CO o ≥ 5 en MX/ES: Experian, Cobre, Cloudflare, Tether, Yuno, Simetrik (CO); Samsara, Kueski, Nelo (MX); Alan (ES 118), N26, Bitpanda, Monzo (ES). Se dejaron fuera las de Brasil (Inter, Gympass, Neon…) por estar en portugués.

**Por qué es poco:** las empresas colombianas grandes **no usan estos 7 sistemas**:
- **Nequi** publica en **Buk** (`lapipolnequi.buk.co`), cuyo `robots.txt` dice `User-agent: * / Disallow: /` (solo deja pasar a Twitterbot y LinkedInBot). No se lee. Buk lo usan muchas empresas de la región: si Buk habilitara a SoooshBot, sería un solo adaptador para muchas.
- **Rappi** envía a LinkedIn y a su sitio; **Bancolombia, Davivienda, Lulo, Habi** tienen portales propios y no se pudo confirmar su sistema (una comprobación de sus `robots.txt` resultó poco fiable y no se usa).
- Empresas probadas sin tablero en estos sistemas: Mercado Libre, Platzi (ya estaba), Wompi, Treinta, Siigo, Alegra, Truora, Globant, entre otras.

**Siguientes caminos reales:** (1) pedir a Buk que habilite el identificador SoooshBot; (2) revisar otros ATS con JSON-LD público (Teamtailor, BambooHR, Comeet, Pinpoint, Workday) en las empresas que sí interesan; (3) Magneto365 (ya conectada) ya cubre a muchas empresas colombianas grandes que publican allí.

## 11. Buk: Luk conectada; los tableros por empresa de Buk siguen cerrados (28-nov-2026)

- **Juan informó** que Buk habilitó a SoooshBot para leer ofertas. **Pero el `robots.txt` de `*.buk.co` no cambió** (comprobado: `User-agent: * / Disallow: /`; solo Twitterbot y LinkedInBot tienen reglas). Nuestro lector se rige por ese archivo, así que **los tableros por empresa (`nequi.buk.co`, `cotrafa.buk.co`…) siguen sin leerse**. Lo que hay que pedirle a Buk: un grupo `User-agent: SoooshBot` con las mismas líneas `Allow` que ya tiene Twitterbot (`/s/*`, `/trabaja-con-nosotros`, `/seleccions/*/public_url_preview`). Nuestro lector prefiere el grupo propio sobre `*`. Hasta entonces no se pide ninguna página de esos dominios (al investigar se pidió una por error el mismo día).
- **Luk (`takealuk.com`) sí está conectada** (`LUK` en `portal.ts`, migración `0025_source_luk.sql`): es el portal de empleos de Buk para CO, MX, CL, PE y BR. Su `robots.txt` abre a los bots genéricos; el sitemap trae **4.362 ofertas** con fecha de hoy y las 10 comprobadas traían JSON-LD completo con país. Corrida real de prueba: 12 ofertas de CO, CL, PE y MX bien clasificadas. Solo tecnología, como los demás; Luk es de varios países, así que no declara país por defecto.
- Las ofertas de Nequi **no** aparecen en Luk (no la usa); siguen dependiendo del `robots.txt` de su tablero Buk.

## 12. Buk: tableros de empresas conectados con la identidad que Buk sugirió (28-nov-2026)

- **Decisión de Juan** (28-nov-2026, tras hablar con Buk): Buk habilitó la lectura de ofertas y dijo que lo mejor es que Sooosh se identifique como Twitterbot (su `robots.txt` solo permite `/s/*` y `/trabaja-con-nosotros` a Twitterbot y LinkedInBot; a `*` le cierra todo y no modificarán el archivo por un proyecto pequeño).
- **Implementación** (`lib/sources/portals/buk.ts`): la fuente `portal:buk` usa `User-Agent: Twitterbot/1.0 (compatible; SoooshBot/0.1; buscador de ofertas)` —nuestro nombre va dentro— y evalúa el `robots.txt` con el grupo de Twitterbot. **Solo esta fuente y solo en `*.buk.co`**; las demás siguen siendo `SoooshBot`. Respeta lo que ese grupo permite y se detiene ante 401, 403, 429 o 5xx.
- **Excepción a la regla «no fingir otro bot»** de `portal.ts`: es deliberada, nace de una indicación expresa del dueño del sitio y queda limitada a Buk. **Pendiente de Juan:** archivar aquí el mensaje de Buk con fecha y nombre de quien lo dijo.
- **Empresas leídas** (lista `BUK_TENANTS`): Nequi, Cotrafa, Ceiba, Erco, Riopaila Castilla, Mayagüez, Softer's Place. Prueba real: ≈ 100 vacantes listadas, todas con JSON-LD y país `CO`. Nequi hoy solo publica «Banco de Talentos» (formulario para dejar la hoja de vida), que se descarta por no ser una vacante. Para sumar más empresas de Buk basta añadir su subdominio a `BUK_TENANTS`; faltan por descubrir (Buk tiene ≈ 11.000 clientes).
- **Límites**: la lista de empresas es manual; los listados de Buk muestran solo las vacantes publicadas; se leen solo ofertas nuevas, sin cerrar las que desaparecen (las cierra la caducidad de 60 días).

## 13. Descubrimiento de tableros de Buk por nombre (29-nov-2026)

Se probó `https://<nombre>.buk.co/trabaja-con-nosotros` (una petición por nombre, 1 por segundo, identidad acordada con Buk) para **377 nombres** de empresas colombianas (neobancos, fintech, tecnología, startups, banca, seguros, retail, universidades). Aparecieron **5 tableros nuevos**: **Wompi** (22 vacantes de noviembre, casi todas de tecnología), **Lulo Bank** (7, pero de 2025: la caducidad de 60 días las cerrará), Cobre (0), Coltefinanciera (0) e Inter Rapidísimo (subdominio `tuya`, 2 de 2024–2025). Con los 7 anteriores, `BUK_TENANTS` tiene **12** empresas.

**Por qué solo 5 de 377:** muchas empresas usan otro sistema (Bancolombia, Davivienda, Rappi, Nequi-productos…) o el nombre de su subdominio no coincide con el de la empresa (Nequi es `lapipolnequi`). Adivinar subdominios tiene un techo; lo que de verdad ampliaría la lista es que **Buk comparta qué clientes tienen tablero público**. Aviso: «Wompi», «Cobre», «Lulo» coincidieron con el nombre simple, así que probar variantes (`<nombre>co`, `<nombre>colombia`, `lapipol<nombre>`) puede encontrar algunas más.

## 14. Empresas de México y España por tablero de ATS (29-nov-2026)

Mismo método que la §10 (≈ 250 nombres de empresas de MX y ES y multinacionales que contratan allí, probados en 6 sistemas, y los tableros hallados pasados por los adaptadores reales): **24 tableros nuevos**, 13 registrados. Datos: `docs/fuentes-empresas-mx-es-2026-11-29.json`.

Registradas (ofertas atendibles): **Plata Card** (MX 93, CO 31), **Ebury** (ES 49), **TravelPerk** (ES 55), **Jobandtalent** (ES 15, CO 3), Mirakl (ES 14), Dropbox (MX 15), Sequra (ES 12), Femsa (MX 6), Holded (ES 7), Wallapop (ES 3), Baubap (MX 2), Typeform (ES 2), Fotocasa (ES 1). Descartadas: Adyen (casi todo Brasil) y las que no tienen ninguna oferta atendible (Spotify, LinkedIn, HP, GoDaddy, Squarespace, Sonatype, Disney, Empathy, Personio).

**Lectura**: los neobancos y startups de México y España **sí** usan Greenhouse, Lever, Ashby y Recruitee (a diferencia de la banca colombiana, §10), así que este camino rinde mucho más allí. Bancos grandes (BBVA, Santander, CaixaBank, Sabadell, Banorte…) y las grandes de consumo no aparecieron: usan Workday, SuccessFactors u otro.

## 15. BambooHR: nuevo sistema de selección con fintech de México y Colombia (29-nov-2026)

Se probaron ≈ 570 nombres de empresas de CO, MX y ES en tres sistemas más con API pública: **BambooHR** (`{empresa}.bamboohr.com/careers/list`), **Breezy** (`/json`) y **Pinpoint** (`/postings.json`): 57 tableros. Contando países sobre la lista cruda, **solo BambooHR rinde para nuestros países**; Pinpoint (inDrive: 11 en México de 158) y Breezy (Tigo: 55, todas de Guatemala) quedaron fuera por ahora.

**Adaptador** `lib/sources/adapters/bamboohr.ts` (lista + detalle de cada vacante, tope de 80 por tablero, 300 ms de pausa; descarta marcadores como «Test», «Demo Job», «Spontaneous Job Application»; no se declara «completa» si hay más vacantes que el tope). Migración `0028_ats_bamboohr.sql` (amplía la restricción de `source_companies.ats`).

**Registradas (ofertas de países atendidos medidas con el adaptador real):** Konfío (MX 39), Klar (MX 15), Zubale (MX 17), Parser (CO 4, ES 10, AR 11), Wallbox (ES 15), Jobandtalent (ES 10), Albo (MX 7), Bold (CO 6), Zinobe (CO 4), Bitso (MX 4), Talent Garden (ES 3), Le Wagon (ES 1). Descartadas por solo tener ofertas de prueba: Clara, Digital House, Justo, PostHog, Zendesk, Capgemini, Sherpa, Jumbo, Liberty.

**Error encontrado por la prueba del adaptador:** `parseAtsUrl` tomaba `www.bamboohr.com` (su sitio comercial) como una empresa llamada «www».

## 16. Qué sistema usa cada gran empleador, y Workday (29-nov-2026)

**Huella de sistemas.** Se abrió la página de empleo de ≈ 100 grandes empleadores de Colombia, México y España (robots respetado) y se buscaron enlaces a cada sistema de reclutamiento. Hallazgos: **Magneto365 ya cubre a muchas colombianas grandes** (Éxito, Sura, Tigo, Homecenter, Scotiabank Colpatria, Coomeva, ISA, Uniandes), que ya leemos; **elempleo** (Alpina, Banco Popular, Drummond) está vedado por su `robots.txt`; **Workday** (Rappi, Tigo, Repsol) y **SuccessFactors** (Alpina, Terpel, Femsa, Naturgy) son los de las grandes; ≈ 30 sitios no respondieron a SoooshBot. **Buk** y **BambooHR** aparecieron en Nequi, Clip y Klar.

**Workday.** Cada tablero tiene una API pública sin clave (`/wday/cxs/{empresa}/{sitio}/jobs`, lista de 20 por página y detalle por vacante); su `robots.txt` solo veda `/refreshFacet/`. El nombre del sitio se descubre en la línea `Sitemap:` del `robots.txt` del tablero. Probando ≈ 400 nombres × 6 servidores se hallaron **53 tableros**. Adaptador `lib/sources/adapters/workday.ts` (token `empresa.wdN.Sitio`; filtra por el país del lugar de la lista antes de pedir cada detalle; tope de 80 detalles; lectura parcial: nada se cierra por no aparecer). Migración `0029_ats_workday.sql`.

**Registrados** (ofertas atendibles medidas con topes de 25 por tablero: son cifras mínimas): BBVA (MX 22, ES 3), Ferrovial (ES 18), Acciona (ES 9), Medtronic (CO 7, ES 3), Rappi (CO 4; PE y BR se descartan o entran como Latinoamérica), TransUnion (CO 4), HP (ES 6, MX 3), Santander (MX 5), Iberdrola (ES 5), Repsol (ES 5), Maersk/APM (ES 4, MX 4, CO 2), Salesforce (MX 5), Mastercard (MX 4), Pfizer, Visa, Diageo, Intel. Datos: `docs/fuentes-workday-2026-11-29.json`. Fuera: los que no tienen ofertas atendibles (Orange, Nvidia, Cisco, Unilever, Teleperformance…) y los dominados por otros países (Chevron: Argentina; Tigo: Centroamérica).

**Pendiente**: SuccessFactors (Alpina, Terpel, Femsa, Naturgy) y los tableros de Workday de empresas que no estaban en mi lista de nombres.

## 17. Sitios de empleo de empresas colombianas (30-nov-2026)

- **Sondeo:** 210 dominios de empresas colombianas × 21 subdominios típicos (`trabajos.`, `careers.`, `jobs.`, `talento.`…): robots.txt, sitemap y una oferta de muestra. Resultado: 17 sitios con vacantes en su sitemap; 7 con datos estructurados útiles (JSON-LD o microdatos), 8 sin ellos, 2 cuya página de oferta no abre. Los datos del sondeo no se guardan en el repositorio (carpeta de trabajo volátil).
- **Registrados** (`lib/sources/portals/empresas.ts`, fuente `portal:empresas`, cada 12 h, migración `0030`): Terpel, Ecopetrol, ISA, Colsubsidio (SuccessFactors con sitio propio, microdatos) y Choucair, Sofka (Teamtailor, JSON-LD). Se leen con el lector de portales (robots.txt, sitemap, una página por oferta con pausa), todos los cargos con tecnología primero; la empresa sale del `hiringOrganization`.
- **Primera lectura real:** 79 ofertas nuevas (Colsubsidio 20, Choucair 20, Sofka 20, Terpel 15, Ecopetrol 3, ISA 1). El tope de la corrida se reparte entre sitios (≈ 20 cada uno), así que Colsubsidio (70 vacantes), Choucair y Sofka (22) se completan en las siguientes corridas. De ISA casi todo es de Brasil (CTEEP) y se descarta por país e idioma.
- **Fuera por ahora:** EY (9 625) y Cognizant (18 702) son globales y casi todo fuera de nuestros países; Jumbo, Pragma, Tata, Cafam, Addi, Wompi y Alpina no publican datos estructurados en la oferta; PwC y Avianca listan vacantes pero su página no abre sin navegador. Wompi ya entra por Buk. **Descartados tras revisarlos (30-nov-2026):** Alpina usa SuccessFactors clásico (`career19.sapsf.com`), cuyo `robots.txt` cierra todo (`Disallow: /`) y no publica sitemap; y Femsa (`careers.femsa.com`) responde 302 con una página «Loading» sin destino a cualquier cliente que no sea un navegador (protección contra bots). Se respetan ambos; no se leen.
- **Para sumar otro sitio:** agregarlo a `EMPRESAS` (su sitemap y la forma de la dirección de una oferta; `successFactors()` o `teamtailor()` si es de esos) y repetir una lectura real.

## 18. Workday: filtro por país y lectura rotativa (30-nov-2026)

- **Búsqueda ampliada:** se probaron los 13 centros de datos de Workday (`wd1…wd502`) con ≈ 1 000 nombres. De 97 tableros hallados, 44 eran nuevos; la API da el conteo exacto por país (filtro `locationCountry`), así que se midió con una sola petición por tablero. Registrados el 30-nov-2026 los que tienen más de 5 ofertas en CO, MX o ES: Hitachi (CO 116, MX 87, ES 98), Valeo (MX 113, ES 45), AIG (MX 31, ES 9, CO 5), Amadeus (CO 23, ES 9), Unisys (MX 15, CO 11, ES 3), CrowdStrike (ES 15), Restaurant Brands International (MX 5) y Kavak (México; su API no lista países). El resto son empresas de Estados Unidos o globales sin ofertas en nuestros países.
- **Corrección al lector (`lib/sources/adapters/workday.ts`):** antes recorría la lista global (tope de 1 000) y filtraba por lugar después; en un tablero global como Hitachi (2 000) apenas llegaba a 7 ofertas nuestras de ≈ 300. Ahora, si el tablero ofrece el filtro `locationCountry`, pide solo Colombia, México y España; y si lo ofrece pero no tiene lugares nuestros, no pide nada.
- **Lectura rotativa:** el tope de detalles pasa a 120 por tablero. Se leen primero las ofertas nuevas y con lo que sobra se refrescan algunas ya guardadas, con una ventana que gira cada 6 h (`round`): las ofertas de fuentes por tablero se cierran tras 10 días sin verse, así que no se pueden simplemente omitir las conocidas.

## 19. Descubrimiento a partir de listas públicas (30-nov-2026)

- **Listas usadas:** repositorios públicos de GitHub con empresas que contratan en tecnología (`awesome-jobs-colombia`, `companies-with-public-salary` de Manfred, `european-remote-software-companies`, `Remote-Jobs-List`, `awesome-remote-job`) + 119 startups y empresas de tecnología de CO/MX/ES escritas a mano. Resultado: ≈ 1 230 nombres nuevos.
- **ATS (Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters):** 240 tableros hallados; se midió cada uno con los adaptadores reales y `externalToDraft`. **74** traen alguna oferta atendible; se registraron los **45** con ≥ 2 ofertas en Colombia, México, España o remotas para Latinoamérica (p. ej. Truelogic 32 remotas + CO 10 + MX 10, Veeva ES 57, DoiT ES 34, Affirm ES 30, Docplanner ES 23, Pleo ES 15, Mutt Data MX 7, Skydropx CO 4 + MX 3, Aplazo MX 7). Entran en la próxima corrida de «Empresas» (cada 6 h).
- **Sitios propios (JSON-LD/microdatos):** 146 sitios con vacantes en su sitemap; casi todos son portales globales de empleo (PowerToFly, VirtualVocations, 4DayWeek, AIDevBoard…) o empresas de Estados Unidos (Home Depot, Capital One, Intuit, NetApp…) sin ofertas relevantes para CO/MX/ES. **No se registró ninguno.** Los portales globales requerirían revisar sus términos antes de leerlos.
- **Lección:** las listas de empresas «remote-first» rinden en ATS (ofertas remotas abiertas a Latinoamérica), no en sitios propios.

## 20. Catálogo único de plataformas y Gem (21-dic-2026)
`lib/sources/platforms.ts` reúne en un solo sitio los sistemas de selección que se reconocen por la dirección, con su estado: `readable` (hay lector), `blocked` (protege la lectura automática) o `closed` (sin API pública sin clave). Al agregar un enlace de uno que no se sabe leer, el mensaje dice cuál es y qué hacer, sin abrir la página. Sondeo del 21-dic-2026 (una petición por plataforma, con la identidad `SoooshBot`): **Gem** tiene API pública de tableros (`api.gem.com/job_board/v0/{tablero}/job_posts/`, 200, JSON con descripción) → lector nuevo `adapters/gem.ts` (migración `0046_ats_gem.sql`, aplicada); **Rippling** responde con el desafío de Cloudflare (403) → `blocked`; **Workday** de Porch también (429 con `cf-mitigated: challenge`) → no se salta; **iCIMS** no respondió, **Oracle** devolvió 504, **Jobvite** solo trae HTML, **Join** retiró su API v1 (la v3 pide revisión), **Pinpoint** no tiene el JSON público probado → `closed`. Para sumar un lector: fila en `platforms.ts`, adaptador, migración de `source_companies_ats_check` y entrada en `companies.ts`, `sync.ts`, `detect.ts` y `directory.ts`.

## 21. Más portales de LATAM: sondeo del 21-dic-2026

Con la identidad `SoooshBot`: robots.txt, sitemap, una oferta de muestra y términos. **Ninguno se conectó.**

| Portal | Resultado |
|---|---|
| Laborum PE (`laborum.pe`) | Sitemap con ≈ 50.000 ofertas, pero la **página de la oferta responde 403**: no se lee |
| Trabajopolis (Bolivia) | ≈ 1.039 ofertas en sitemap; la página de la oferta responde **403** |
| Buscojobs (Uruguay y familia) | 521 ofertas en Uruguay (13 de tecnología por el título), con JSON-LD, pero sus **términos prohíben robots y lectura automática** sin un acuerdo. Colombia además responde 403 al sitemap |
| Trabajito (Bolivia) | `robots.txt` permite todo; 801 ofertas (33 de tecnología), con JSON-LD. **No hallé sus términos** (su página de privacidad no carga sin navegador): pendiente de decisión |
| Tecoloco (Centroamérica) | El sitemap solo trae categorías, sin ofertas |
| Encuentra24, Bumeran PE, Aptitus, Acción Trabajo, Empleos.net | Sin ofertas estructuradas comprobadas en este sondeo |
| JobStreet | `robots.txt` responde 403 |

**Lectura:** en los portales generales de LATAM que quedan, lo de tecnología es poco (decenas por país) y los grandes bloquean. El volumen que falta está en LinkedIn (solo por la persona) y en portales que requieren un acuerdo.

## 22. Lista de control para una fuente nueva (30-dic-2026)

Nacida de «estamos perdiendo ofertas valiosas por culpa de nuestra lógica» (Wompi, Magneto, diseñadores). Antes de activar una fuente, TODO esto:

1. **Permiso y lectura**: `robots.txt` abierto y, si hace falta, el permiso escrito archivado en `docs/PERMISOS-FUENTES.md`. Identificador propio y pausa entre peticiones.
2. **Medir contra la base**: ¿cuántos avisos tiene (sitemap o API) y cuántos son del sector? `node --env-file-if-exists=.env.local scripts/qa/audit-source.mjs <portal> 50` lee solo el sitemap y dice «del sector N de M» y lista los títulos que descarta pero mencionan algo del sector.
3. **Revisar los 50 sospechosos** que imprime ese script: ninguno debe ser una oferta valiosa. Cada uno que sí lo sea se agrega a `tests/fixtures/gold-titles.json` (solo el título y su familia; el repositorio es público) y se corrige la regla de `lib/jobs/classify.ts` hasta que `tests/gold-titles.test.ts` pase. Con la auditoría de este día (Hireline, Luk, Trabajando, Chiletrabajos, Magneto) salieron: consultores SAP, ingeniería/modelado de datos, seguridad TI, auditor TI, practicantes de TI, scrum coach, project manager TI.
4. **Probar con 20 ofertas reales**: leer 20 páginas y comprobar título, empresa, país, modalidad, enlace de postulación e idioma.
5. **Decidir sus filtros** y escribirlos aquí: tope de antigüedad (45 días solo en portales y feeds remotos; las empresas con tablero propio no), cuántos títulos dudosos abrir (`doubtful`), páginas por corrida (`maxPages`) y si lee completo (`complete: true` cierra lo que desaparece; los portales por sitemap NO).
6. **Calidad de fuente** para duplicados: `sourceRank` en `lib/sources/ingest.ts` (empresa directo > feeds remotos > portales).
7. **Tras activarla**: mirar «Qué descartamos hoy» (Ajustes → Administración) tras la primera corrida y la cola «Descartadas sospechosas»; y que `pnpm sync --check` no marque «⚠ RINDE POCO».

### Filtros por fuente hoy
- **Portales por sitemap** (Magneto, Chiletrabajos, Trabajando, Gallito, Infoempleo, Luk, Hireline): título de la dirección → tecnología + hasta 40 dudosos; tope 45 días; nunca cierran por ausencia; ofertas leídas por corrida: 100 (Magneto y Chiletrabajos 250, Luk 150).
- **Buk y sitios de empresas**: todos los cargos con tecnología primero; sin tope de 45 días; Buk relee sus tableros y reabre lo publicado.
- **ATS de empresas** (Greenhouse, Lever, Ashby…): sin tope de 45 días; leen completo y cierran lo que ya no aparece (con el freno de cierres en masa).
- **Feeds remotos y Get on Board**: tope de 45 días.
