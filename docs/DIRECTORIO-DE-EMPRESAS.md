# Directorio de empresas y cobertura de ofertas (27-dic-2026)

Pedido de Juan: poblar la app con muchas más ofertas, mapear empresas (bancos, startups, empresas por nacer), saber dónde publican y llevar a la persona directo a su página de ofertas. Solo LATAM y España.

## Punto de partida medido (27-dic-2026, base real)
- 5.560 ofertas activas. Por país: Chile 1.854 · **Colombia 933** · sin país 807 (remotas globales) · México 555 · España 492 · Argentina 244 · Perú 220 · Brasil 212.
- 326 tableros de empresas activos y 269 empresas candidatas (solo 16 «activa»; 116 «sin_tablero»).
- La sincronización está sana: corre a diario (Get on Board, empresas, portales y remotas) y creó 6.243 ofertas en 30 días.
- **Mercado Libre no se lee hoy**: solo aparece en Magneto. Su sitio de empleo (`careers-meli.mercadolibre.com`) pinta las vacantes con JavaScript, su `robots.txt` prohíbe `/api` y su sitemap no lista ofertas: no hay forma legítima de leerlas por máquina. Se resuelve con el directorio (botón a su página).
- **Bancolombia**: su página de oportunidades se pinta con JavaScript y sin JSON-LD. **Davivienda** publica por Magneto (ya se lee). **Scotiabank Colpatria** es ahora Davibank. **Lulo Bank** y **Nequi** usan Buk (ya se leen).

## Qué se hizo
1. **Directorio de empresas** en Fuentes (tercer grupo, «Directorio de empresas»): cada tarjeta abre la página de empleo de la empresa en otra pestaña; si aún no la hallamos, abre sus ofertas en LinkedIn (búsqueda por nombre). `candidateDirectory` (lib/sources/directory.ts), `DirectoryTile`, tope de 800 filas hacia el navegador.
2. **Siembra** (`scripts/discovery/seed-directory.mjs`): ~190 empresas grandes de LATAM y España (bancos de Colombia, Chile, México, Perú, Ecuador, Panamá, Costa Rica, RD y Argentina; retail; telcos; consultoras; fintech). Halla su página de empleo sin saltarse bloqueos: un dominio que no responde se guarda sin dominio y su botón lleva a LinkedIn.
3. **Lista pública `remote-es/remotes`** (empresas españolas con contrato español en remoto): se tomaron solo los hechos (nombre y página de ofertas). 46 empresas con tablero legible entraron a la lectura diaria y 224 al directorio con su enlace (`scripts/discovery/import-remotes-es.mjs`).
4. **Empresas que ya publican en nuestros portales**: las 549 con 2 o más ofertas activas y sin tablero propio pasaron a candidatas (`origen = ofertas-activas-2026-12-27`); la revisión semanal intenta hallar su dominio y su tablero y, si lo logra, las promueve a lectura.
5. **Sondeo de tableros por nombre** (`scripts/discovery/probe-boards.mjs`, Greenhouse, Lever, Ashby, Workable, SmartRecruiters y Recruitee, un pedido por segundo): ver resultado abajo. Buk: 0 tableros nuevos entre ~280 nombres (`probe-buk.mjs`).
6. **Compartir sin Atajo (iPhone y Mac)**: el script de Gmail lee ahora los correos con la etiqueta «Sooosh»: en LinkedIn, Compartir → Correo, envíatelo y etiquétalo (o crea un filtro). Solo se leen enlaces de LinkedIn.

## Lo que NO se puede (y por qué)
- LinkedIn: sin API pública y sus términos prohíben el rastreo. Seguimos con lo que dispara la persona: alertas por correo, campana, archivo de datos, compartir y pegar.
- Mercado Libre, Bancolombia, Itaú, Banco de Occidente: sin lectura por máquina permitida o sin datos estructurados. Quedan en el directorio.
- Computrabajo, elempleo y similares: bloquean a bots o lo prohíben (ver `docs/FUENTES-DE-EMPLEO.md`).

## Ideas para seguir (por impacto)
1. **Seguir empresas del directorio**: una campana en cada tarjeta; si la empresa abre su tablero, avisa.
2. **Directorio que se llena solo**: cada empresa que aparece en una oferta guardada o compartida entra como candidata con su enlace.
3. **«Estado de la empresa»** en cada tarjeta: ofertas activas aquí, última vez que publicó, salario típico.
4. **Páginas de empresa de Magneto** (`/co/empresas/…`): una vez listadas, dan el enlace directo a todas las vacantes de bancos y corporativos colombianos.
5. **Más ATS de LatAm**: Gupy (Brasil), Hiringroom, Factorial, Teamtailor y Rippling con sus API públicas.
6. **Portales con JSON-LD abierto**: Laborum Perú (≥ 49.999), Trabajando.cl y Gallito ya medidos; falta leer sus términos antes de activarlos.
7. **Aviso «publicada hace N días»** para ordenar por frescura (lo que pidió Juan: llegar a tiempo).
8. **Tarjeta de empresa con «Cómo postular»**: correo, formulario o LinkedIn Easy Apply.

## Hallazgo del 28-dic-2026: los portales releían siempre las mismas páginas
Medido con `scripts/discovery/magneto-gap.mjs`: el sitemap de Magneto tiene 33.522 avisos, 937 con título de tecnología y **391 sin guardar**. Cada corrida leía solo 100 y las que resultaban fuera del sector (el título engaña: «técnico hidráulico») no se recordaban, así que las mismas ~100 páginas más recientes se pedían una y otra vez y las demás nunca llegaban (la corrida del 26-dic: 100 leídas, 3 nuevas). Arreglo: `REMEMBER_SKIPPED` ahora incluye todos los portales (marca mínima cerrada que se borra a los 14 días, igual que Buk). Resultado esperado: en pocas corridas se leen los 391 pendientes. Verificar con el mismo script.

## Campana por empresa del directorio (28-dic-2026)
Cada tarjeta del directorio lleva una campana (`aria-pressed`). Al activarla se guarda en `followed_candidates` (migración 0056, RLS activo, solo el servidor la toca; `PUT/DELETE /api/companies?id=…&kind=directorio`). La fase de radar de `pnpm sync` (`runCandidateBells`) busca las candidatas que pasaron a «activa»: avisa UNA vez («X ya publica ofertas en Sooosh», campana + push), la suma a «empresas que sigues» si su plataforma tiene ficha y borra la marca. Entra en la exportación y el borrado de cuenta.
