# Calidad de las ofertas: el embudo (31-dic-2026)

Objetivo (Juan): una base **nutrida y de valor**, no un número grande de ofertas malas. Este documento fija los criterios con datos medidos (`node --env-file-if-exists=.env.local scripts/qa/quality-report.mjs`) y separa lo que se puede **quitar** de lo que solo debe **bajar** en el orden. Nada de esto está activado: son propuestas para decidir.

## Radiografía de hoy (6.941 ofertas activas)
| Señal | Cuántas | Lectura |
|---|---|---|
| Publicadas hace más de 40 días | 2.365 (34 %) | **2.149 siguen publicadas** (la fuente las lista hoy); solo 214 no se ven hace 3 días |
| Más de 90 días | 1.201 | casi todas en tableros de empresas (Greenhouse 1.140 > 40 d, Recruitee 242, Ashby 224, Lever 212) |
| Casi vacías (< 200 caracteres, sin requisitos, sin responsabilidades y sin habilidades) | 52 | basura clara |
| Delgadas (< 400 caracteres y sin requisitos ni responsabilidades) | 174 | dudosas |
| Sin empresa | 5 | casi nada |
| Sin país | 1.076 (15 %) | no entran bien en los filtros por región |
| Título de menos de 10 caracteres | 46 | **son válidos** («Tech Lead», «UX Writer», «Pentester»): NO es criterio |

## Lo que NO conviene hacer
- **Quitar por «más de 40 días» solo.** El 91 % de esas ofertas sigue abierto en la empresa. Una vacante de un tablero que lleva 3 meses publicada puede ser real (cargos difíciles de llenar) o un «siempre contratando». La edad sola mezcla las dos.
- **Quitar por título corto.** Los títulos cortos del sector son normales.
- **Borrar.** Todo lo que se aparte se **oculta con motivo** y se puede recuperar («Era válida» ya existe en Administración → «Qué descartamos hoy»).

## El embudo propuesto (de lo más seguro a lo más discutible)
1. **Alcance** (ya existe): clasificador de cargo, región, idioma, 45 días en portales.
2. **Vigencia** (ya existe + ajuste): cierra lo que la fuente ya no lista; la fase `verify` revisa enlaces. *Ajuste propuesto:* una oferta de portal que no se ve hace 3 días y tiene más de 40 días sale (214 hoy), sin esperar a la regla de los 10 días.
3. **Contenido mínimo** (nuevo, **ocultar**): sin descripción útil = menos de 200 caracteres **y** sin requisitos, responsabilidades ni habilidades. Hoy 52. Se guardan con estado `oculta` y motivo «sin contenido», no se borran.
4. **Confianza** (nuevo, **bajar, no quitar**): «oferta fantasma» ya tiene `assessGhost`; se propone que `probable` baje al fondo de su tramo y que lo antiguo de tablero (> 90 días) vaya detrás de lo reciente. Ya ocurre en parte porque el feed va por fecha.
5. **Duplicado** (ya existe): clave título+empresa+país y mejor fuente conservada en la misma fila.
6. **Utilidad para la persona** (ya existe en parte): las de sus cargos de interés van primero; falta usar el encaje con el CV como desempate.

## Hecho el 31-dic-2026 (decidido por Juan)
- **Ocultas con motivo** (`status = 'oculta'`, `hidden_reason`, `hidden_at`; migración 0061): 52 «sin contenido» y 207 «antigua sin ver» (portales con más de 40 días y sin verse hace 3 días). Solo del feed: nunca lo agregado a mano ni tableros de empresas. Se les quitó el vector. Para devolver una: `update jobs set status = 'activa', hidden_reason = null, hidden_at = null where id = …`.
- **Filtro de 90 días siempre encendido** en el buscador (`MAX_AGE_DAYS` en `lib/jobs/search.ts`, dentro de `base()`): no toca la fila, solo la consulta; lo agregado a mano (`origin = 'manual'`) queda fuera del corte. También baja el número total que se ve.

## Ocultar o borrar: qué pasa con la base de datos
| | Ocultar (`oculta`) | Cerrar (`cerrada`) | Borrar |
|---|---|---|---|
| La fila ocupa espacio | **Sí** (≈3,7 KB: 1,5 KB de texto + 2 KB de vector) | Sí, 14 días y luego se borra sola | **No** |
| La fuente la vuelve a traer | **No se reactiva** (sirve de «lápida») | Se reabre sola | **Vuelve a entrar** como nueva, y otra vez habría que filtrarla |
| Se puede devolver | Sí, un cambio de estado | Sí (14 días) | No |
| Alivia la base | Solo si además se le quita el vector y el texto | Sí, a los 14 días | Sí (el archivo no se achica hasta un `VACUUM`, pero el espacio se reutiliza) |
Conclusión: **ocultar protege la calidad, no el espacio**; **borrar protege el espacio, pero sin una lápida la oferta regresa en la siguiente lectura**. Por eso el diseño es por etapas:
1. **Filtro en la entrada** (lo ideal): lo que no pasa el mínimo **ni se guarda**; se cuenta en el embudo («Qué descartamos hoy») con su motivo. No ocupa espacio y no hay vuelta.
2. **Ocultar con motivo y sin carga** (lo histórico y lo dudoso): se conserva una fila delgada (enlace, motivo, fechas; ≈0,4 KB) y se le quita el vector y el texto. La fuente no la reactiva. Si la persona o Juan marca «Era válida», se vuelve a leer completa.
3. **Borrar la lápida** a los 30 días solo si la fuente ya no lista esa oferta (si la sigue listando, se queda para que no regrese).
4. **Lo cerrado** ya se borra a los 14 días y pierde el vector al cerrar. Hoy hay 15.523 cerradas (el pico viene de las reglas nuevas de antigüedad del 30-dic); bajarán solas. Se les quitó el vector hoy (≈9 MB).
Presupuesto: plan gratis = 500 MB. Hoy 143 MB (29 %). Meta: no pasar de 250 MB (50 %) y avisar al llegar a 350 MB (70 %).

## El puntaje de calidad: cómo funcionaría
Un número de 0 a 100 por oferta, **igual para todas las personas** (la calidad de la oferta), separado del **encaje personal** (qué tanto le sirve a ESTA persona). La app ordena con las dos cosas; la persona ve una señal sencilla que le ayuda a decidir si entra.

### Las cinco familias de señales (100 puntos)
| Familia | Puntos | Qué mide | Ejemplos de señales |
|---|---|---|---|
| **Contenido** | 30 | ¿Se entiende qué hay que hacer? | descripción ≥ 400 caracteres (+10), tiene requisitos (+6), responsabilidades (+6), habilidades detectadas (+4), cargo reconocido por el clasificador y nivel (+4) |
| **Transparencia** | 25 | ¿Dice lo que la persona necesita para decidir? | empresa con nombre real (+8), salario publicado (+8), modalidad y ubicación (+5), tipo de contrato (+2), vía de postulación clara: enlace directo o correo (+2) |
| **Frescura** | 20 | ¿Sigue vigente? | 0–14 días: 20; 15–45: 14; 46–90: 6; > 90: 0; visto en la última lectura de su fuente (+0, sin verse: −10); fecha de cierre futura |
| **Confianza** | 15 | ¿Es de fiar? | fuente directa de la empresa (+8) > portal (+4) > agregador (+2); sin señales de «oferta fantasma» (+4); enlace verificado vivo (+3) |
| **Uso real** | 10 | ¿Qué hace la gente con ella? (solo cuando hay datos) | tasa de apertura y de guardado frente a descarte, por tipo de oferta (tabla `events`) |
**Penalizaciones duras** (restan, no ocultan solas): «TBD»/texto de relleno, título solo con signos, enlace con señal de cierre, empresa «confidencial» sin otra información.

### Cómo se usa
- **Ordenar:** dentro de cada tramo de fecha, primero lo de sus cargos de interés, luego por `calidad × encaje`. Un empate de fecha lo desempata la calidad.
- **Decidir a cuál entrar (lo que ve la persona):** una señal discreta en la tarjeta, no un número: «Completa» (≥ 70), nada (40–69) o «Poca información» (25–39). Al abrirla, el detalle dice por qué en dos o tres frases («Publica salario y requisitos; reciente»). Nada de números sueltos que parezcan una nota sobre la empresa.
- **Embudo (ocultar):** solo por debajo de 25 **y** sin ninguna protección.

### Protecciones (lo que impide ocultar algo valioso por error)
Nunca se oculta: lo agregado a mano o «Curated by Sooosh»; lo guardado por alguien; lo que coincide con los cargos de interés de una persona con encaje alto; tableros de empresas confirmados vivos que tengan contenido mínimo; cualquier oferta de una fuente que hoy está fallando (no se ve por culpa de la fuente, no de la oferta). Y todo lo oculto lleva su motivo y se puede devolver («Era válida»).

### Cómo se pone en marcha sin riesgo (cuatro pasos)
1. **Sombra (1 semana):** se calcula y se guarda `jobs.quality` y `jobs.quality_why` (las 3 señales que más pesaron), **sin cambiar nada** de lo que se ve. Se mira la distribución: cuántas caen en cada franja, de qué fuentes.
2. **Revisión a mano:** se leen 100 ofertas de la franja < 25 y 100 de 25–39. Si más de 3 de cada 100 son valiosas, se ajustan los pesos antes de seguir (igual que el conjunto de títulos de verdad).
3. **Orden:** la calidad solo desempata y baja lo débil al final del tramo. Reversible con una bandera.
4. **Embudo en la entrada:** lo < 25 y sin protección ya no se guarda (queda contado, con motivo, en «Qué descartamos hoy»), y lo histórico < 25 se oculta con motivo.
Cambios de código y de base: columnas `quality` y `quality_why`, un módulo puro `lib/jobs/quality.ts` con pruebas (tabla de casos), el cálculo en la ingesta y el barrido de lo ya guardado.

## Decisiones pendientes de Juan
- ¿Hacemos el puntaje, empezando por la etapa «sombra»?
- ¿La señal en la tarjeta («Completa» / «Poca información») sí o no? (cada marca extra pesa en una tarjeta ya cargada)
- ¿Bajamos el tiempo de lo cerrado de 14 a 7 días? (libera ≈ 15 MB y no pierde nada que se use)

## Etapa sombra del puntaje: en marcha (31-dic-2026)
- **Qué hay:** `lib/jobs/quality.ts` (`scoreJob`, función pura, `tests/quality.test.ts`), columnas `jobs.quality` (0–100) y `jobs.quality_why` (las 3 señales que más pesaron; migración 0062, ya aplicada), cálculo en la ingesta (`qualityCols` en `lib/sources/ingest.ts`, nunca rompe el guardado: si falla, la oferta entra sin puntaje) y barrido de lo ya guardado (`scripts/qa/backfill-quality.mjs [--aplicar]`, 6.982 ofertas).
- **Qué NO hace:** nada lo lee. No ordena, no oculta, no se muestra. Quitar la columna o ignorarla no cambia nada de la app.
- **Cuenta 90 puntos** (contenido 30, transparencia 25, frescura 20, confianza 15) escalados a 100; «uso real» (10) espera datos. «Sin ver» solo penaliza lo del feed.
- **Primera lectura** (6.982): 0–24: 1 · 25–39: 60 · 40–69: 4.104 · 70–100: 2.817. Promedios: Get on Board 81, Workday 76, Workable 73, Ashby 72, Greenhouse 67, Lever 65, portales 64, remotas 63, Recruitee 60, Breezy 39.
- **Frescura:** el puntaje envejece; la ingesta lo recalcula en cada lectura, pero lo no leído se queda con la fecha del último cálculo. Repetir el barrido a mano antes de revisar.
- **Siguiente (revisión a mano):** leer 100 ofertas de 25–39 y las de menor puntaje por fuente; si más de 3 de cada 100 son valiosas, ajustar pesos antes de la etapa «orden».

## Revisión a mano de la franja baja (31-dic-2026)
Se leyeron 100 ofertas (las 60 de menor puntaje y 40 más de la franja siguiente). Hallazgos con la primera versión del puntaje:
- **Falsos negativos (ofertas buenas con puntaje bajo), ≈ 55 de 100:** portales chilenos con «Empresa Confidencial» pero muy estructurados (12 requisitos, 11 habilidades) y la descripción vacía; ofertas de Prosegur, Indra, TalentCross. Causa: ocultar la empresa restaba 12 puntos y «descripción vacía» no contaba la estructura.
- **Basura real (≈ 20 de 100):** bolsas de talento disfrazadas de puesto («Duckworks Talent Network», «Data Community» de Kruger con 2.085 días, «Não encontrou a sua vaga…», «Talent Pool / Future Opportunity» de Monks, «Talent Community» de Launchpad, «Join Binance's Global Talent Network»), y las 5–7 de Tigo Guatemala con 60–90 caracteres y 130–213 días.
- **Fuera del sector (no es un problema de calidad, es de alcance), ≈ 8 de 100:** «Psicólogos en Tecate», «Expositores Nutriólogos», «Voice Contributor», «Ads Quality Rater», «Socio de Negocios Comisionista», «Maestro Liniero», «Electromecánico Faena Minera». Pasaron el clasificador de cargo.
- **Duplicados que el deduplicador no ve (≈ 10 de 100):** la misma oferta chilena repetida con «Confidencial» / «Empresa Confidencial» y con modalidad distinta («Software Engineer Full Stack (.NET Core / React)» ×7, «Analista de Soporte TI» ×4). La clave título+empresa+país no las une porque la empresa y a veces el título cambian.
- **Error mío en el puntaje:** penalizaba «su fuente ya no la lista» a los portales, que solo se leen buscando ofertas nuevas y nunca vuelven a «verse».

**Ajustes hechos (siguen en sombra):** empresa oculta resta menos (4 en lugar de 12); una oferta con 5 o más requisitos y responsabilidades cuenta como estructurada aunque no tenga descripción; texto mínimo (< 100 caracteres y sin estructura) resta 8; bolsa de talento resta 25; «no se vuelve a ver» solo penaliza fuentes que se releen completas.
**Resultado:** franja < 40: 70 ofertas (antes 61 en 25–39 más 1 bajo 25). De esas, ≈ 60 son bolsas de talento, 5 son de Tigo (viejas) y 3 son ofertas reales con poco texto. Es decir, ≈ 4 de 100 valiosas en la franja baja, en el borde del umbral acordado (3 de 100).

**Pendiente de decidir (nada de esto está aplicado):**
1. Ocultar las bolsas de talento (≈ 60) con motivo «bolsa de talento». Es la regla más limpia: el título lo dice.
2. Unir duplicados chilenos de «Confidencial» (cambiar la clave de deduplicación para ignorar empresas ocultas y la modalidad).
3. Revisar el alcance: cargos de salud, oficios y trabajo por encargo entran por el clasificador.

## Etapas 1 a 3 y señal en la tarjeta: hechas (31-dic-2026, Juan aprobó)
1. **Barrido con datos frescos** y recálculo DIARIO: `refreshQuality` (`lib/jobs/quality-refresh.ts`) corre en la fase `fetch` del cron justo después del vencimiento y escribe solo lo que cambió (`scripts/qa/refresh-quality.mjs` lo ejecuta a mano). El puntaje ya no envejece.
2. **Orden por calidad** (`weakLast` en `lib/jobs/search.ts`): dentro de cada tramo de fecha, primero los cargos de interés, luego lo normal por fecha y AL FINAL lo de «Poca información» (< 40). Sin puntaje cuenta como normal. Nunca cambia de tramo. Interruptor: `QUALITY_ORDER`.
3. **Embudo en la entrada** (`ingest`): una oferta NUEVA con menos de 25 puntos no entra; se cuenta como «Poca información» en «Qué descartamos hoy» con 12 ejemplos y su motivo. Lo que ya está guardado se actualiza siempre (nunca se descarta por puntaje), los tableros de las propias empresas (Greenhouse, Lever, Ashby, Workday…, Buk) quedan fuera del embudo porque la empresa los confirma vivos, y las bolsas de talento entran. Así el embudo solo actúa sobre portales y fuentes remotas. Interruptor: `QUALITY_FUNNEL`; umbral: `QUALITY_FUNNEL_BELOW`. Histórico: las 22 ofertas bajo 25 eran bolsas de talento (con su marca): no se ocultó nada.
4. **Señal en la tarjeta:** «Completa» (≥ 70) y «Poca información» (< 40), sin número, al final de la fila de marcas; el detalle explica por qué.
Pruebas: `quality`, `quality-refresh`, `quality-funnel`, `quality-order`, `talent-pool-mark`. Para apagar cualquiera: cambiar su interruptor en `lib/jobs/quality.ts` (no hace falta migrar nada).
