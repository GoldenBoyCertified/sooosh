# Sincronización automática de ofertas

Una corrida al día, en tu Mac, sin servidores ni costo: `pnpm sync` habla directo con Supabase y con Ollama (usa `.env.local`).

## Qué hace, en orden
1. **Fuentes** (cada una con su cadencia: Get on Board 3 h, empresas 6 h, portales y remotas 12 h; se omiten si aún no toca. Tras 3 fallos seguidos se pausan 12 h. Remotive pide ≤ 4 lecturas al día): Get on Board → empresas del directorio (Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters, Personio) → portales (Chiletrabajos, Trabajando.cl; solo ofertas nuevas de tecnología, 100 por corrida) → remotas (Remotive, Jobicy, Himalayas).
2. **Vencimiento**: cierra lo que dejó de valer. Vigencia declarada vencida; remotas no vistas en 21 días; ofertas de portales de más de 60 días. Get on Board y las empresas cierran solas lo que ya no aparece (lectura completa). Cerrar no borra: la oferta deja de mostrarse y revive si la fuente la vuelve a traer.
3. **Privacidad**: borra los eventos de más de 90 días.
4. **IA local**: estructura las ofertas pobres en cola (presupuesto de 20 min; si Ollama no responde se detiene sin error) y calcula los vectores que falten.

Cada fuente deja una fila en `sync_runs` (qué leyó, cuántas nuevas/actualizadas/cerradas, error) y el texto va a `data/sync.log`.

## Comandos
| Comando | Qué hace |
|---|---|
| `pnpm sync` | Corre lo que toque |
| `pnpm sync --phase=fetch,vectors` | Solo esas fases (`fetch` = leer fuentes y vencer; `vectors`; `enrich` = IA que estructura) |
| `pnpm sync --check` | Revisa la salud; sale con error si Get on Board o las empresas llevan demasiado sin sincronizar |
| `pnpm sync --force` | Todas las fuentes, aunque se hayan leído hoy |
| `pnpm sync --only=remote:jobicy,portal:trabajando` | Solo esas |
| `pnpm sync --minutes=30` | Presupuesto de tiempo para la IA local |
| `pnpm sync:install` | Programa la corrida diaria a las 03:30 (launchd; si el Mac estaba dormido, corre al despertar) |
| `pnpm sync:uninstall` | Quita la programación |

## Límites conocidos
- Solo corre con el Mac encendido o al despertar; la IA local necesita Ollama abierto (si no, las fuentes se sincronizan igual y la IA queda para el día siguiente).
- Cuando la app esté desplegada con cuentas, esto pasa a un cron del servidor; el código de `lib/sources/schedule.ts` se reutiliza tal cual.

## Una corrida a la vez
Un candado en la base (`sync_locks`, caduca a los 90 min) impide que dos corridas (GitHub y el Mac) se pisen: la segunda se retira sin error. El estado por fuente se ve en `/admin/ofertas` → «Sincronización automática».

## Dónde corre cada cosa (20-nov-2026)
- **GitHub Actions** (`.github/workflows/sync.yml`, cada 3 h, minuto 17): empresas, portales y fuentes remotas + vectores con Ollama en el runner + revisión de salud. Medido en la primera corrida real: 593 s para leer fuentes, 164–176 s para 147–237 vectores.
- **Tu Mac** (`pnpm sync:install`, cada 3 h mientras esté encendido): todo lo anterior si toca, más el estructurado con el LLM local (lo único que necesita tu Mac).
- **Get on Board** responde 403 al cliente HTTP de Node desde GitHub, pero 200 a `curl` con la misma identificación SoooshBot. Con autorización de Juan (20-nov-2026) su adaptador reintenta una vez con `curl` (`fetchWithCurlFallback`), así que corre también en la nube. Para desactivarlo: `SYNC_CURL_FALLBACK=0`.
- Los 403 de Ashby/Workable y el 429 de Himalayas de la primera corrida eran de ráfaga (con pausas y reintentos cortés pasan): Himalayas ya trajo 147 ofertas nuevas desde GitHub.

## Reloj propio en Supabase (20-nov-2026)
GitHub no disparó su cron programado en este repositorio (sondas de 28 min y la ventana de las 15:17 UTC sin corridas; las manuales sí funcionan). Por eso la base de datos lanza el workflow:
- `pg_cron` ejecuta `public.trigger_sync_workflow()` a los minutos 17 de cada tercera hora (UTC, trabajo `sooosh-sync-dispatch`), que llama con `pg_net` a la API de GitHub (`workflow_dispatch` de `sync.yml`, respuesta 204). Migración `0015`.
- El token de GitHub (fine-grained, solo el repo `sooosh`, permiso *Actions: Read and write*) está en **Supabase Vault** con el nombre `github_dispatch_token`; nunca en el repositorio. Sin el secreto la función no hace nada. Prueba real del 20-nov-2026: 204 y una corrida lanzada.
- Si GitHub vuelve a disparar su propio cron, no pasa nada: cada fuente tiene su cadencia y el candado impide corridas simultáneas.
- Para quitarlo: `select cron.unschedule('sooosh-sync-dispatch');` y revocar el token en GitHub.
- Pendiente recomendado: el token se creó sin fecha de caducidad; conviene reemplazarlo por uno con caducidad (y actualizar el secreto en el Vault).


## La IA que estructura ofertas también corre en GitHub (29-nov-2026)

El workflow `sync.yml` tiene un segundo trabajo, `enrich`, que corre **después** de la lectura (`needs: sync`) y aunque esta falle (`if: !cancelled()`):

1. `pnpm sync --pending-enrich` cuenta las ofertas activas que esperan a la IA. **Si es 0 no instala nada.**
2. Si hay: restaura del caché `~/.ollama` (`qwen2.5:7b-instruct` ≈ 4,7 GB + `bge-m3` ≈ 1,2 GB), instala Ollama y corre `pnpm sync --phase=enrich --minutes=35 --runner=cloud` (rondas de 5 ofertas hasta agotar los 35 min; después recalcula los vectores de lo cambiado).
3. Rendimiento medido (docs/BENCHMARKS.md): ≈ 56 s por oferta en un runner de 4 CPU sin GPU → ≈ 40 ofertas por ciclo, ≈ 330 al día (el ciclo es cada 3 h). Antes de la IA, las reglas (`drainByRules`, en el trabajo `sync`) resuelven la parte estructurada sin modelo.
4. Decisión de Juan (29-nov-2026): Ollama en el runner cuenta como «Ollama local» de la regla de costo cero (sin API de pago ni nube de IA). Los minutos de Actions no cuestan (repositorio público).
5. El candado propio `sync-enrich` impide que el Mac y GitHub procesen la cola a la vez; el Mac sigue pudiendo vaciarla con `pnpm sync --phase=enrich`.
6. Si el 7B no cabe o la calidad baja, se apaga borrando el trabajo `enrich` del workflow (no toca nada más).


## 5-dic-2026: un solo disparador
El workflow `sync.yml` ya no tiene `schedule`: solo `workflow_dispatch`, lanzado por `pg_cron` (trabajo `sooosh-sync-dispatch`, minuto 17 de cada tercera hora UTC; 16 de 16 ejecuciones buenas en las 48 h anteriores). Antes había dos disparadores (el calendario de GitHub, con retrasos y ~3 corridas al día, y `pg_cron`), lo que duplicaba las corridas y los correos de error. **No hay respaldo si `pg_cron` o su token de Vault fallan**: se lanza a mano con `gh workflow run sync.yml`. Ver `docs/INCIDENTES.md` (5-dic-2026).

## Títulos de publicaciones de LinkedIn guardadas con el Atajo (28-dic-2026)
- El Atajo guarda en producción con reglas (`readPost`: frase «Buscamos X», o el cargo en su propia línea; nunca un saludo). No hay Ollama allí.
- Si ninguna regla reconoce el cargo, la fase `enrich` de `pnpm sync` (tu Mac, cada 3 h con launchd) lo revisa con Ollama (`refineTrackedTitles`): una sola vez por oferta (`offer.titleChecked`), y solo vale una respuesta cuyas palabras estén todas en el texto. Con Ollama apagado se reintenta en la próxima corrida.
- `scripts/repair-tracked-titles.mjs` vuelve a leer con las reglas actuales los títulos ya guardados.

### Lectura de publicaciones de LinkedIn: banco de pruebas (28-dic-2026)
- `lib/offer/post-text.ts` (`normalizePostText`): NFKC (las negritas «𝗖𝗶𝘂𝗱𝗮𝗱» vuelven a ser letras), viñetas de emoji → «- », guiones pegados, adornos fuera de los títulos.
- `lib/offer/post-fields.ts` (`readPostFields`): cargo, empresa, país, modalidad, sueldo, años, requisitos, funciones, deseables, descripción y contacto, con reglas.
- `tests/fixtures/linkedin-posts.ts` + `tests/post-bench.test.ts`: banco con la respuesta correcta por campo (textos sintéticos). **Cuando una publicación real falle, se agrega aquí su versión anónima** antes de arreglar el lector.
- Sin cargo reconocible el título es «Vacante de LinkedIn» (nunca una oración ni un saludo) y la fase `enrich` en el Mac lo corrige con Ollama.

## Auditoría de datos, vencimiento y búsqueda (28-dic-2026)
Se midió antes de cambiar (`scripts/qa/health-report.mjs`, `expiry-sample.mjs`, `search-bench.mjs`; todos solo leen):
- **Vencimiento**: 5.375 de 5.523 ofertas activas nunca se habían revisado (el verificador hacía 60 por corrida y 3 por sitio). En una muestra de ofertas activas con ≥ 21 días: muertas el 100 % de Magneto (el enlace redirige a la lista), 67 % Infoempleo, 53 % LUK, 40 % Chiletrabajos, 33 % Jobicy; Trabajando e Hireline seguían vivas. Himalayas responde 403 a todo (no se revisa; se cierra por «no vista en 21 días»). Ahora: 400 por corrida, 80 por sitio, sitios en paralelo, desde los 7 días, y una oferta con una señal de cierre se vuelve a mirar a las 6 h (antes a los 6 días). Primeras 4 corridas: ~1.600 enlaces revisados, ~100 cerradas, ~500 con una señal pendiente de confirmar.
- **LinkedIn guardado** (`tracked_offers`): `jobs/view` cerrada = 404 (se detecta, 2 confirmaciones) o 200 con «No longer accepting applications» en cualquier parte de la página (regla nueva, `LINKEDIN_CLOSED`; pendiente de ver un caso real); 429/999 = «no se pudo revisar». Las publicaciones (posts) no vencen y no se revisan.
- **Búsqueda** (`lib/jobs/text-query.ts`, migración `0058`): el índice de texto ahora incluye habilidades y equivalentes español/inglés («diseñador» = «designer»), prefijos, «remoto» como filtro, relajación a «alguna palabra» y tolerancia a errores de tipeo. Banco de 39 consultas: recall@30 0,65 → 0,91; precisión@10 0,94 → 0,99; consultas sin resultados 2 → 0.


## Vigilante y embudo (30-dic-2026)
- `.github/workflows/vigilante.yml` (cada 2 h, `schedule`): corre `pnpm sync --watch`; si no hubo una lectura exitosa de Get on Board o de empresas en 8 h, lanza `sync.yml` y falla para que GitHub avise. Cubre que el token `github_dispatch_token` de Vault venza o que `pg_cron` se detenga. El candado de la base evita corridas dobles.
- `sync_runs.funnel` (jsonb, migración 0027) guarda por lectura: leídas, descartadas por el título sin abrir (`prefiltradas`), inválidas, fuera de región o en portugués, no tecnología, duplicadas, nuevas, actualizadas y cerradas. También sale en el registro de cada corrida («embudo: …»).
- Portales solo de tecnología (Chile): además de lo que el título ya ubica como tecnología, se abren hasta 25 avisos de título dudoso (`basis: ninguna`) por corrida y se decide con la oferta delante.

## Cobertura, vencimiento y límites (30-dic-2026, segunda tanda)
- **Candidatas** (`sync --phase=candidates`, trabajo `descubrir` de `sync.yml`, 15 min por corrida): busca dominio y tablero de empleo de las empresas candidatas (Colombia primero) y promueve al directorio las que tienen ofertas del sector. Antes solo corría a mano (`scripts/candidates.mjs probe`) y 641 llevaban sin revisarse desde el 28-dic. Rinde ≈ 4 por minuto.
- **Cadencias**: portales cada 6 h (antes 12), empresas cada 3 h (antes 6), remotas cada 12 h. El cron de Supabase pasa de `17 */6` a `17 */3`.
- **Verificación de enlaces**: los portales se revisan desde los 2 días de publicados y cada 3 (el resto, desde los 7 y cada 6): sus avisos viven poco (mediana 6,5 días en Magneto, 8,8 Luk, 9,3 Infoempleo).
- **Límite de peticiones**: las rutas pesadas y las públicas (`/api/share`, `/api/share/batch`, `/api/mcp`, `/api/discord`) cuentan en la tabla `rate_limits` (migración 0028), compartida entre instancias, con el límite en memoria como primera barrera. Si la base no responde en 1,5 s no se bloquea a nadie. La sincronización borra lo de más de 1 h.
- **Contenido «pobre»**: medido el 30-dic, solo 44 ofertas activas están realmente vacías (sin requisitos ni responsabilidades y con descripción < 200 caracteres: Chiletrabajos 17, Trabajando 15). Las 855 «sin requisitos ni tareas» incluían 404 que la IA ya procesó y 157 omitidas con descripción.

## Alcance y diccionario de cargos (30-dic-2026, tercera tanda)
- **Alcance (Juan):** tecnología, datos, diseño de TODO tipo e ingeniería cercana a tecnología. Familias nuevas en `lib/jobs/classify.ts`: `diseno-industrial` y `diseno-espacios` (interiores y arquitectónico). **Corrección el mismo día (Juan):** se quitaron el diseño de moda/textil y TODA la ingeniería eléctrica, electrónica, mecánica y de automatización; quedan solo cargos de tecnología (desarrollo, QA/testers, datos, infraestructura, seguridad, soporte, producto…) y diseño. Siguen fuera las demás ingenierías, «ingeniero comercial» (ventas), el diseño instruccional, de viajes, de eventos y organizacional. El nombre `TECH_FAMILIES`/`is_tech` es histórico: significa «dentro del alcance».
- **Variantes de un mismo rol:** `tests/classify-lexicon.test.ts` es el diccionario de aceptación (títulos y sus nombres distintos entre plataformas, y lo que NO debe entrar). Un hueco nuevo se agrega ahí primero y luego a las reglas.
- **Títulos sin clasificar:** cada lectura guarda en `sync_runs.funnel.sinClasificar` hasta 15 títulos que ninguna regla ubicó (familia `otros`); ver el registro de la corrida («embudo») y ampliar el diccionario con los más repetidos.
- Pendiente (siguiente etapa): conjunto de títulos etiquetados para medir precisión y cobertura, y desempate por significado (`bge-m3`) para los títulos que las reglas no resuelven.
- **Reglas de cargos editables (Juan, 30-dic-2026):** tabla `role_rules` (migración 0059) y panel en la administración. Cada regla es una lista de palabras (1 a 8) que el título debe llevar TODAS (por defecto) o CUALQUIERA, y «incluye» en una familia o «excluye» de la app; la vista previa dice cuántas ofertas activas encontraría hoy. La sincronización las carga al iniciar (`loadRoleRules`) y `classifyRole` las aplica: «excluir» manda sobre todo, «incluir» solo si las reglas fijas no ubicaron el título. Una regla afecta lo que se lea desde ese momento, no reclasifica lo ya guardado. Siguiente etapa: filtros por persona en Ajustes.
- **Acceso de administrador por cuenta (Juan, 30-dic-2026):** `ADMIN_EMAILS` (correos separados por comas, solo en `.env.local` y en Vercel; el repositorio es público) deja entrar al panel de administración a quien tenga sesión verificada con ese correo, sin la clave. La clave `ADMIN_TOKEN` sigue valiendo como respaldo. Todas las rutas de administración usan `requireAdminAccess` (`lib/jobs/admin.ts`).

## QA de la ingesta y cobertura de portales (30-dic-2026)
Medido leyendo los sitemaps reales y comparando con la base (solo lectura):
| Portal | Avisos en el sitemap | De tecnología/diseño por título | Faltaban en la base |
|---|---|---|---|
| Magneto365 | 34.932 (35 países) | 1.054 | 745 |
| Chiletrabajos | 35.712 | 1.412 | 491 |
| Luk (Buk) | 5.850 | 390 | 127 |
| Trabajando | 10.845 | 474 | 92 |
| Infoempleo | 8.475 | 151 | 57 |
| Hireline | 296 | 199 | 55 |
Causas y arreglos:
- **Diseñadores sin reconocer**: «diseñador/a gráfico/a» llega de la dirección como «disenador a grafico a» (la «a» suelta) y «diseñador» solo, «director creativo», «ilustrador», «animador 3D», «arquitecto BIM»… caían en «dudosos» y solo se abrían 25 por corrida. Ahora `classifyRole` junta la «a» suelta y reconoce esos cargos (Magneto: diseño digital 82→111, interiores/arquitectónico 5→15). «Diseñador» de ingeniería (energía, HVAC, estructuras, producción) queda fuera.
- **Tope de páginas por corrida**: 100 por portal. Magneto y Chiletrabajos pasan a 250 y Luk a 150 (`PortalConfig.maxPages`), siempre con la misma pausa de 1,2 s; los avisos dudosos que se abren por corrida suben de 25 a 40.
- **Magneto de otros países**: solo se leía `/co/`; ahora todos los países de su sitemap (≈ 440 avisos: Honduras, México, Guatemala, Perú…), con el país tomado de la ruta.
- **Freno de cierres en masa** (`ingest`): si una lectura «completa» fuera a cerrar ≥ 10 ofertas y más del 80 % de las activas de la fuente, no cierra y lo anota (`closeSkipped`). Las ofertas que la fuente trajo pero no se pudieron guardar (datos inválidos) tampoco se cierran por no haberse actualizado (`keepOpen`).
- Una oferta sin título se descarta sin error (la prueba de fuerza la encontró).
- Pruebas de fuerza: `tests/ingest-stress.test.ts` (20.000 ofertas hostiles, textos que podrían colgar las expresiones regulares, páginas con JSON-LD roto) y `tests/ingest-db-stress.test.ts` (1.200 ofertas, lecturas simultáneas, cierres y reaperturas, duplicados entre fuentes).
- Sectores que **no** hacen falta en Magneto: de sus 34.466 avisos de Colombia, ~96 % son operaciones, ventas, administración, finanzas, atención al cliente, RR. HH., salud y construcción: no se abren.

### Caso Wompi en Buk (30-dic-2026)
Wompi SÍ está en la lista de tableros (`wompi.buk.co`, 20 vacantes vivas, 12 de tecnología). En la base solo había 7 activas (por Luk) y las 13 de Buk estaban cerradas. Causas y arreglos:
- **Tope de 45 días** (`MAX_POSTED_DAYS`): cerraba ofertas vivas de empresas con tablero propio (ej. «Desarrollador Full Stack Senior», publicada el 10-nov, seguía en el tablero). Decisión de Juan: no aplica a Greenhouse/Lever/Ashby…/Buk (`ignoresAgeCap`); sigue para portales y remotas.
- **Buk solo leía vacantes nuevas**: una cerrada nunca se reabría aunque siguiera publicada. Ahora relee todos los tableros en cada corrida (`rereadKnown`), reactiva lo que reaparece y cierra lo que salió del tablero solo si TODOS los tableros se leyeron enteros; sin lectura en 10 días se cierra (`expire.ts`).
- **Clasificación**: «Analista de Producto», «Líder de Producto» e «Ingeniería de datos» caían en «otros» y la limpieza del 19-dic las cerró. Ya cuentan como producto y datos.
- Las ofertas que Luk y Buk comparten se muestran una vez (la clave de duplicados): es lo esperado.

## Qué descartamos y el conjunto de verdad (30-dic-2026)

- **Embudo con ejemplos**: cada corrida guarda en `sync_runs.funnel` cuántas ofertas descartó por motivo (fuera del sector, descartadas por el título, fuera de región, portugués, muy antiguas, repetidas, sin cargo) y hasta 12 ejemplos («fuente · título · empresa») de cada uno. Ajustes → Administración → «Qué descartamos hoy» los muestra (`/api/sources/discards`, solo administrador); «Era válida» crea una regla «incluir» con las palabras del título (`role_rules`, se aplica en la próxima sincronización).
- **Conjunto de verdad** (`tests/fixtures/gold-titles.json`, `tests/gold-titles.test.ts`): ~200 cargos reales de Magneto, Chiletrabajos, Luk, Trabajando y Wompi etiquetados a mano (familia esperada, o `null` = fuera del sector). Si una regla nueva rompe uno, la prueba falla. **Cada oferta valiosa que se descubra perdida se agrega ahí** (solo el título, sin datos de personas: el repositorio es público).
- Reglas nuevas que salieron de ahí: TI y datos (administrador de bases de datos, Power BI, BI, analista de IA, arquitecto TI, soporte TI/TIC, auxiliar/alumno/aprendiz de TI o sistemas, coordinador de servicios/proyectos TI, ERP/Dynamics/ITSM, SAP solo si es consultor/desarrollador), seguridad TI (auditor TI), «Analista de producto», «Diseñador» a secas y BIM.

## Fase 3 del plan «no perder ofertas» (30-dic-2026)

- **Cargos ambiguos** («Analista», «Especialista», «Líder», «Consultor»…): si el título no los ubica, decide lo que la oferta pide. Con 2+ habilidades de desarrollo, 3+ de datos o 2+ de infraestructura es de esa familia (`basis: "habilidades"`); con menos, queda fuera. Las otras ingenierías (civil, industrial…) nunca entran por esta vía.
- **Duplicados**: si la misma oferta llega por dos fuentes se conserva UNA, la de mejor fuente (`sourceRank`: empresa directo o Buk > feeds remotos > portales). La mejor reemplaza a la peor **en la misma fila** (se conservan guardados y notas); si la peor llega después, se descarta. Las cargadas a mano nunca se reemplazan.
- **Antigüedad**: el tope de 45 días solo rige para portales y fuentes remotas (ya hecho).
- **Cierres**: freno de cierres en masa y protección de lo que la fuente trajo pero no se pudo guardar (ya hecho).
- **Región e idioma**: el filtro de portugués es deliberadamente conservador (exige varias «ã/õ» y marcadores); `tests/language-guard.test.ts` fija que el español y el inglés no se descartan. Los descartes por región se revisan con las muestras de «Qué descartamos hoy» cuando haya corridas.

## Fase 4: red de seguridad (30-dic-2026)

- **Alerta de rendimiento**: `syncHealth` calcula `lowYield` por fuente: si la última lectura exitosa trajo menos del 30 % de la mediana de las 6 anteriores (y lo habitual era ≥ 20), `pnpm sync health` imprime «⚠ RINDE POCO» y la revisión de salud del workflow falla, así que llega el aviso de «Revisar salud».
- **Descartadas sospechosas** (`lib/jobs/suspicious.ts`, `/api/sources/suspicious`): ofertas que quedaron fuera del sector pero cuyo título menciona algo del sector; se revisan en Ajustes → Administración → «Qué descartamos hoy» y «Era válida» crea la regla.
- **Segunda opinión con IA local: pendiente de decisión.** Ollama solo corre en la máquina de Juan (no en GitHub Actions ni en Vercel), así que la segunda opinión solo puede ser una tarea «home» que sugiere, nunca decide sola. No se construyó hasta que Juan confirme que quiere esa tarea.


## «Rinde poco» y las empresas (31-dic-2026)
`companies` (≈400 tableros por turnos, con esperas por 429) NO entra en la alerta «RINDE POCO»: lo leído por corrida varía por diseño (57 frente a 16.166) y la dejaba en rojo sin fallo real. Las empresas que ya no existen («Sin tablero») se desactivan (`source_companies.active = false`), no se borran.

## Workday desde el Mac (31-dic-2026)
Workday responde 429 a las direcciones de GitHub (20 empresas sin leer desde el 22-dic) y bien a una conexión residencial. Por eso `workday` es su propia fuente (`runner: "home"`, cada 6 h): la nube la omite y la lee el Mac (launchd `app.sooosh.sync`, cada 3 h). «Empresas» (`companies`) ya no incluye Workday. Si el Mac está apagado, Workday queda sin leerse (se marca atrasada a los 7 días). Probar una empresa: `node --env-file-if-exists=.env.local scripts/qa/probe-workday.mjs <token>`.
