# Mercado de ofertas laborales en Colombia (y plan de cobertura)

Pedido de Juan (21-dic-2026): entender cómo se distribuyen las ofertas, en qué plataformas, y detectar la mayor cantidad posible en Colombia y luego en toda Latinoamérica. Este documento es la **foto viva**: cada dato dice de dónde sale. Lo no verificado está marcado como **hipótesis**.

## 1. Cómo se distribuyen las ofertas (lo verificado)

Por qué canal llega una vacante colombiana de tecnología, diseño, producto o datos:

1. **Sistema de selección (ATS) de la propia empresa** — es donde publican las startups y las multinacionales con equipo en el país: Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters, Teamtailor, BambooHR, Workday, Gem. Datos públicos y estables: **la fuente más limpia**. Hoy leemos 318 empresas por esta vía.
2. **Portales generalistas** — Computrabajo, elempleo, Magneto365, Indeed, LinkedIn, Servicio Público de Empleo (SPE). Concentran el volumen, pero solo Magneto365 es leíble (con permiso pendiente); Computrabajo bloquea, elempleo prohíbe, Indeed y LinkedIn solo por enlace.
3. **Portales y marketplaces de tecnología** — Get on Board (conectado), Torre, Multiplica (firma de talento digital; publica en Workable: cuenta `multiplicaa`, ya conectada con 237337).
4. **Firmas de talento y consultoras** (Multiplica, Sofka, Choucair, Globant, Endava, BairesDev…) — publican muchas vacantes «por cliente»; por eso una sola firma aporta decenas de ofertas.
5. **HRIS/ATS regionales cerrados** — Buk (Nequi, Wompi, Luk), SuccessFactors clásico (Alpina): `robots.txt` cierra todo; solo con permiso.
6. **Canales sin página pública** (hipótesis, sin medir): comunidades de Slack/Telegram/WhatsApp, publicaciones en LinkedIn de fundadores y referidos. Es la parte del mercado que no se ve desde un portal y la razón de vigilar empresas **antes** de que abran su página de empleo.

## 2. Qué cubrimos hoy (medido el 21-dic-2026)

- 318 empresas activas en el directorio: Greenhouse 160, Ashby 51, Lever 29, Workday 26, Workable 14, Recruitee 13, BambooHR 12, SmartRecruiters 11, Teamtailor 2.
- Portales: Magneto365, Get on Board, remotas, sitios propios (Terpel, Ecopetrol, ISA, Colsubsidio, Choucair, Sofka).
- Fuera: Computrabajo (bloquea), elempleo (prohíbe), OCC (bloquea), Buk (cerrado), Rippling y la Workday de Porch (desafío anti-bots).

## 3. El ecosistema de donde salen las empresas

- KPMG Colombia Tech Report: edición 2024–2025 con 693 startups y 213 actores mapeados (corte 7-abr-2025); otras ediciones citan 2.126 y 2.295 startups activas (las cifras no concilian: son universos distintos). SaaS ≈ 27 % y fintech ≈ 20 % (La República / Latamfintech).
- Bogotá concentra cerca de la mitad de las iniciativas, luego Medellín, Cali y Barranquilla (Portafolio; cifra antigua).
- Aceleradoras e inversionistas a revisar como **fuentes de nombres**: Y Combinator (colombianos recientes: Callbook AI, Zolvo, Blinka, Hippo.Build), Rockstart, Torrenegra, Parqsoft, Ruta N, iNNpulsa, Wayra, Platanus, 500 Global, Kaszek, Monashees.
- Los fondos publican los tableros de empleo de su portafolio: una sola página trae decenas de empresas (**hipótesis a verificar por fondo**).

## 4. Método de descubrimiento (reproducible)

1. Lista de nombres (listas públicas + conocimiento del ecosistema) → posibles nombres de tablero (`slugsFor`).
2. Cada nombre se prueba contra las API públicas de cada ATS (`scripts/discover-companies.mjs`, 1 petición cada 0,5 s por plataforma; Workable cada 2,5 s).
3. Cada tablero hallado pasa por nuestros adaptadores reales y `externalToDraft`: solo cuenta lo que **atendemos** (sector y país).
4. Se registran las que tienen ofertas en Colombia o ≥ 3 en la región (`--apply`).

## 5. Corrida del 21-dic-2026 (≈ 400 empresas × 10 plataformas)

- **Entrada:** 399 nombres (fintech, proptech, logística, educación, consultoras, multinacionales con equipo en Colombia, fondos) → 448 nombres de tablero × 10 plataformas (Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters, Teamtailor, Breezy, BambooHR, Gem) = 4.109 pruebas con los adaptadores reales.
- **Salida:** solo 36 tableros con ofertas atendibles en la región; 24 pasan el filtro (Colombia o ≥ 3 en la región, sin Brasil) y **5 eran nuevos**: Ayenda (CO), Sofka (Teamtailor: EC, PA, MX), Betterfly y Tenpo (CL) y Tigo Guatemala. El resto ya estaba (Addi, Truelogic, Nubank, Despegar, Tether, Wizeline, Cloudflare, Skydropx, Clara, Yuno…).
- **Lectura honesta:** adivinar el nombre del tablero **ya rinde poco en Colombia**: las empresas colombianas que usan estos ATS ya estaban, y la mayoría de las startups del país no publica en ninguno de ellos (publican en LinkedIn, en su sitio con otro sistema, o aún no tienen página de empleo). Para crecer de verdad hay que descubrir por **dominio y página de empleo** (no por adivinar el slug) y vigilar a las que aún no contratan: ese es el siguiente paso (§6).

## 6. Siguientes pasos

- Tabla de **candidatas** con estados (descubierta → página hallada → ATS detectado → leíble → activa) y tarea semanal que las promueva.
- Lectura de las páginas de portafolio de fondos y aceleradoras.
- Permisos por escrito: Magneto365, Computrabajo, elempleo, SPE, Buk.
- Medidor de cobertura por país, fuente y familia de cargo.
- Repetir el molde en México, Chile, Argentina, Perú, Uruguay, Ecuador, Brasil, Panamá y Costa Rica.

## 7. Registro de corridas


- **21-dic-2026** · 4.109 pruebas de tablero · 5 empresas nuevas · método y resultado en §5. Script: `scripts/discover-companies.mjs` (ahora también lee Gem).
- **21-dic-2026 · tabla de candidatas** (`company_candidates`, migración `0047`, `lib/sources/candidates.ts`, `scripts/candidates.mjs`): 126 empresas del ecosistema colombiano y de la región, sembradas con nombre y dominio, se revisaron **por dominio** (páginas `/careers`, `/jobs`, `/trabaja-con-nosotros`, `careers.`, `jobs.`…, y los enlaces que hay en ellas). Resultado: **8 con tablero que leemos** (Konfio, Fintual, Toku, Tenpo, Mural, Despegar entre ellas; casi todas ya estaban, Konfio por BambooHR es nueva), **67 con una página de empleo real pero sin sistema que sepamos leer** (empleo dentro de su propio sitio, sistema cerrado o página que se arma con JavaScript), y **51 sin ninguna página de empleo reconocible** (se revisan cada semana por si abren una). Estado por estado: `node --env-file=.env.local scripts/candidates.mjs report`.
- **Lectura honesta:** descubrir por dominio confirma que la mayoría de las startups colombianas **no publica en un ATS con API pública**. El volumen está en LinkedIn, Magneto365, Computrabajo y en sitios propios. Para cubrirlo hay que (a) leer las 67 páginas propias con un extractor por sitio (o JSON-LD, si lo tienen), (b) conseguir permisos con los portales, y (c) la vía de LinkedIn solo por enlace de la persona.
- **Medidor de cobertura** (mismo script, `report`): hoy hay 5.914 ofertas activas; por país CL 1.851, CO 975, MX 623, ES 514, AR 269, BR 223, PE 207, y 1.022 sin país. Por fuente: portales 2.766 (Trabajando.cl, Magneto365, empresas), remotas 1.556, Greenhouse 602, Get on Board 283, Ashby 255, Workable 143, Workday 123.
