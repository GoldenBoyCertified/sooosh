# Auditoría del importador de fuentes y plan de QA (1-ene-2027)

Alcance: lectura de fuentes (ATS, portales, remotas, Get on Board), alta manual de empresas y enlaces, ingesta, vencimiento, cron y compatibilidad de navegadores. Pedido por Juan antes de la versión «friends and family».

**Estado base medido hoy:** `tsc --noEmit` limpio; `pnpm test` 295 archivos / 2.537 pruebas en verde. Supabase: RLS activo en todas las tablas (19 sin política a propósito: solo el servidor las toca); sin avisos críticos.
**Las sondas** (archivos de prueba temporales, ya borrados) confirmaron cada hallazgo marcado «CONFIRMADO» con el código real. Lo marcado «leído» sale de leer el código, sin ejecutar.

## Hallazgos (por prioridad)

**Estado 1-ene-2027:** I1, I2 e I3 corregidos, con pruebas permanentes en `tests/audit-2027-01-01.test.ts` (`safeIso` + reintento fila a fila en `ingest`; `isPrivateAddress` reescrita para IPv6 escondido/CGNAT/reservadas; `--runner=cloud` en `sync.yml`). **I4–I9 también corregidos (1-ene-2027)**, cada uno con pruebas (`tests/audit-parte1…4*.test.ts`): I5 portales (un fallo por página ya no pierde lo leído; se detiene tras 5 seguidos), I6 remotas (fechas tolerantes y fallos por categoría/país), I7 (freno de cierre en masa desde 4 ofertas), I8 (las ocultas cuentan como gemelas), I4 (verificación con presupuesto de 12 min y alertas antes), I9 (`anySignal`/`timeoutSignal` con respaldo para Safari antiguo; `toSorted` está en componentes de servidor, no afecta). Pendientes: I10–I13.

| # | Gravedad | Hallazgo | Evidencia | Arreglo propuesto |
|---|---|---|---|---|
| I1 | **ALTA** | **Una sola fecha inválida en una oferta tumba la fuente entera.** `externalToDraft` pasa `postedAt`/`validThrough` tal cual; Postgres rechaza el bloque completo de 100 y `ingest` lanza: 0 guardadas, y se repite en cada corrida. Los portales leen `datePosted` de JSON-LD sin validar («30/12/2026», «2026-02-30»…). La ruta manual (`saveTrackedOffer`) sí valida con `validDate`; la ingesta no. | CONFIRMADO (sonda A/A2: 0 filas) | Validar ambas fechas en `externalToDraft` (inválida → `undefined`) y en `ingest` reintentar fila a fila si un bloque falla, contando la descartada. |
| I2 | **ALTA** | **SSRF: el filtro de red local deja pasar IPv4 mapeado en IPv6 y CGNAT.** `http://[::ffff:127.0.0.1]/`, `[::ffff:10.0.0.1]`, `[::ffff:c0a8:1]`, `[::ffff:a9fe:a9fe]` (metadatos), `100.64.0.0/10` y `fec0::` pasan `assertPublic`. Afecta `/api/link`, `/api/offer`, Atajo, lector de páginas de empresas. (La auditoría del 22-dic probó 19 formas, no estas.) Riesgo real bajo en Vercel, pero es la ruta que cualquier amigo puede usar. | CONFIRMADO | Normalizar `::ffff:x.x.x.x` y su forma hex antes de comprobar; bloquear 100.64/10, 192.0.0/24, 198.18/15, fec0::/10; usar `ipaddr`-like o `node:net` `BlockList`. Idealmente fijar la IP resuelta al conectar (DNS rebinding, leído). |
| I3 | **ALTA** | **El workflow de sync ejecuta Workday desde GitHub.** `sync.yml` llama `pnpm sync --phase=fetch` sin `--runner=cloud`; `sync.mjs` usa «home» por defecto, así que el turno «solo desde tu Mac» corre en la nube, recibe 429 y el paso «Revisar salud» falla (2 de las últimas 8 corridas, correos de error; «leyó 3, lo habitual 144»). | CONFIRMADO en logs de Actions 53118178505 y 53099470313 | Añadir `--runner=cloud` al paso «Leer fuentes». |
| I4 | media | **El job de sync toca el tope de 45 min** (2 de 8 corridas canceladas, una en «Verificar sospechosas», otra en «Instalar Ollama»). «Evaluar alertas» va DESPUÉS de verify: si verify se corta, ese ciclo no se avisa a nadie. | CONFIRMADO en logs | Mover alertas antes de verify, o separar verify en su propio job; acotar `BATCH` por tiempo. |
| I5 | media | **Un timeout en una página de portal pierde todo lo leído antes.** `fetchPortal` no captura errores por página; la excepción sube a `run`, que descarta las ofertas ya leídas. Como el orden es determinista, una URL que siempre cuelga puede bloquear al portal para siempre. (`fetchCareerPages` sí lo captura.) | CONFIRMADO (sonda P) | `try/catch` por página: anotar y seguir (o detener limpio devolviendo lo leído). |
| I6 | media | **Fuentes remotas: una fecha rara aborta toda la fuente.** `iso()` lanza `Invalid time value` (p. ej. Remotive `publication_date` inválida); además los errores en la 3.ª categoría descartan lo leído en las dos primeras. | CONFIRMADO (sonda B) | `iso()` tolerante + captura por categoría/país como ya hace Jobicy. |
| I7 | media | **Cierre en masa solo se frena con ≥ 10 candidatas.** Una fuente chica (≤ 9 ofertas activas) con una lectura parcial cierra casi todo: 8 activas, leída 1 → 7 cerradas. | CONFIRMADO (sonda C3) | Frenar también cuando se cierra > 80 % y hay ≥ 3, o exigir ≥ 2 lecturas seguidas sin verla (como `verify`). |
| I8 | media | **Lo que la persona oculta reaparece si otra fuente trae la misma oferta.** La detección de duplicados solo mira ofertas `activa`, no `oculta`. | CONFIRMADO (sonda C1: 2 filas) | Incluir `oculta` en la búsqueda de gemelas y descartar la nueva. |
| I9 | media | **`AbortSignal.any` en la búsqueda principal** (`components/jobs/job-search.tsx:310,350`): Safari < 17.4 (iOS 16 o anterior) lanza `TypeError` y la búsqueda no carga. `toSorted` en `/registro` y Ajustes: Safari < 16. | leído (compatibilidad documentada de los navegadores) | Función `anySignal()` con respaldo; `[...x].sort()`. |
| I10 | baja | `DELETE /api/companies` sin `try/catch` (500 sin mensaje si la base falla). `POST` con dos personas siguiendo la misma empresa nueva a la vez: la segunda choca con el índice único (`ats, token`) y ve «No pudimos revisar esa empresa». `token` distingue mayúsculas en la base pero no en las comparaciones (`Acme`/`acme` pueden duplicar). | leído | Capturar 23505 y reutilizar la fila; guardar el token en minúsculas. |
| I11 | baja | `parseAtsUrl` con `apply.workable.com/api/v3/accounts/{x}/jobs` devuelve token `jobs` (índice 4 en vez de 3). | CONFIRMADO (sonda D) | Corregir el índice. |
| I12 | baja | Quitar o pausar una empresa deja sus ofertas «activas» hasta 10 días (`SOURCE_STALE_DAYS`); sus filas de `followed_companies` quedan huérfanas. | leído | Al desactivar, cerrar sus ofertas o avisar; limpiar seguimientos. |
| I13 | baja | El anonimato del límite: `x-forwarded-for` ausente agrupa a todos en `ip:?`. | leído | Usar la IP de Vercel (`x-real-ip`) como respaldo. |

**Confirmado sano:** URL canónica conserva `gh_jid` y otros ids (no colapsa tableros con dominio propio); candado atómico del sync; lecturas simultáneas no duplican; ingesta idempotente; robots.txt y paradas ante 403/429; cabeceras ASCII; rutas `/api` con sesión por defecto y tabla de políticas probada.

**No cubierto a fondo (declararlo antes de salir):** la extensión de formularios en Chrome/Safari reales, el marcador de Indeed, Atajo/Discord/MCP, pruebas visuales en dispositivos reales y carga con varias personas a la vez.

## Orden sugerido de arreglos antes de invitar a la gente
1. I1 y I2 (datos y seguridad), 2. I3 (una línea, elimina el ruido rojo), 3. I5–I8, 4. I9, 5. el resto.
Cada arreglo lleva su prueba (las sondas de hoy sirven de base: se convierten en pruebas permanentes) y `lint + tsc + build + test`.

---

# Plan de QA para «friends and family»

## Capa 1 · Automática (se corre en cada entrega)
1. `pnpm lint && pnpm exec tsc --noEmit && pnpm build && pnpm test`.
2. **Pruebas nuevas de regresión** (una por hallazgo I1–I8, I11): fecha inválida en ingesta y en remotas; IPs mapeadas/CGNAT; portal con página que falla; fuente chica con lectura parcial; oculta + gemela; token con mayúsculas.
3. **Prueba de contrato por adaptador** (las 12 plataformas + 3 remotas + Get on Board + 7 portales): respuesta vacía, `{}`, HTML con 200, JSON truncado, campos nulos/numéricos donde va texto, fechas en 5 formatos, título larguísimo, 1.000 ofertas. Criterio: nunca lanza, nunca cierra, siempre informa.
4. **Prueba del workflow**: una prueba que lea `sync.yml` y exija `--runner=cloud` en el paso de lectura.
5. `scripts/qa/security-1.mjs` y `security-2.mjs` (ampliar `security-2` con las direcciones de I2).

## Capa 2 · Semi-automática contra el servidor de Juan (WebKit)
| Recorrido | Pasos | Resultado esperado |
|---|---|---|
| Pegar enlace de oferta | Greenhouse, Lever, Ashby, Workable, LinkedIn, Indeed, portal CO, enlace corto lnkd.in | Se guarda o dice claro por qué no; nunca 500 |
| Pegar página de empleo de empresa | con ATS conocido, Workday, ATS cerrado (iCIMS), sin ATS | Propone seguir / explica; «Seguir» trae ofertas |
| Enlaces hostiles | `javascript:`, `[::ffff:127.0.0.1]`, `localhost`, 100.64.x, redirección a IP privada, 10 MB, PDF, login wall | Rechazo con mensaje en español |
| Doble envío / dos personas | mismo enlace dos veces; dos cuentas siguen la misma empresa nueva | Una sola fila, sin error genérico |
| Límites | 40 peticiones/min en rutas pesadas; máximo de ofertas guardadas; 600 empresas | Mensaje claro, no 500 |

## Capa 3 · Operación (datos reales, solo lectura)
Tras cada corrida del cron revisar en Administración → Fuentes: corridas en verde; «Empresas con error» = 0; `closeSkipped` = 0 salvo incidente; `invalid` = 0 o con ejemplo; ninguna fuente «atrasada»; duración del job < 35 min. Ver cada 3 h durante las primeras 48 h y luego diario. Consulta útil: `select target, ok, fetched, closed, error from sync_runs order by finished_at desc limit 40`.

## Capa 4 · Compatibilidad de navegadores y dispositivos (manual, por Juan y amigos)
Matriz mínima: iPhone Safari (iOS 16, 17, 18 si hay), Safari escritorio, Chrome escritorio y Android, Firefox. En cada uno: entrar con Google, subir CV, buscar y filtrar, guardar oferta, pegar enlace (y botón «Pegar»: Firefox/Safari piden permiso de portapapeles), crear alerta, instalar la app (PWA), instalar la extensión. Anotar versión del navegador y captura del fallo.

## Capa 5 · Piloto escalonado
1. Juan + 2 personas 48 h con el monitoreo de la Capa 3 activo. 2. Si sin incidentes, abrir al resto. 3. Canal único para reportes (qué hiciste, navegador, captura). 4. Criterio de salida a «listo»: 7 días sin corrida roja, 0 errores 500 en registros, I1–I3 cerrados.

## Lista de «no salir sin»
- [ ] I1, I2, I3 corregidos y con prueba
- [ ] Capa 1 en verde
- [ ] Capa 2 ejecutada y sin 500
- [ ] Capa 4 en iPhone y Chrome
- [ ] Juan revisó el monitoreo 48 h
