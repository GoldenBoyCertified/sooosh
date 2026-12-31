# Sistema de diseño de Sooosh — estructura, medidas y capas

Creado el 20-dic-2026 a pedido de Juan: «no tienes criterios claros de diseño; estás diseñando a como te voy pidiendo cosas». Este documento es el **criterio**. Antes de tocar cualquier pantalla se lee; si una decisión no está aquí, se **agrega aquí primero** y luego se aplica. Complementa a `DESIGN-PATTERNS.md` (principios y movimiento) y `DESIGN-TOKENS.md` (tokens con nombre) y a las reglas de `CLAUDE.md`.

## 1. Cómo se decide (en este orden)
1. ¿Ya existe un componente de shadcn o de la app que lo resuelve? Se usa tal cual (`components/ui/*`, `Tile`, `PageShell`, `CompactSelect`, `SettingSelect`…).
2. ¿Se repite en dos sitios? Entonces es un componente (o una constante en un solo archivo), no una cadena de clases copiada.
3. ¿La medida está en las escalas de abajo? Si no, no se inventa: se elige la más cercana o se cambia la escala **aquí**.
4. Se revisa cada par de elementos contiguos (espacio elegido a propósito) y cada borde compartido (mismo contenedor).

## 2. Escalas (las únicas permitidas en pantallas)
**Espacio** (Tailwind, múltiplos de 4 px):
| Paso | px | Uso |
|---|---|---|
| `1` | 4 | título y su descripción; ícono y texto muy pegados |
| `2` | 8 | **entre hermanos de un bloque**; **margen exterior del shell**; separación entre columnas y entre tarjetas de una lista |
| `3` | 12 | solo relleno interno de una `Tile` |
| `4` | 16 | **relleno interno de un panel/cápsula**; separación de secciones densas |
| `6` | 24 | **entre bloques** de una pantalla o drawer |
| `8` | 32 | solo entre columnas de una página de lectura (`OfferPage`) |
No se usan 5, 7, 9, 10, 28… en layout de pantallas. Los «aires» para barras flotantes salen de una constante (ver §6), no de números sueltos (`pb-24`, `pb-28`, `pb-72`).

**Radios de los controles (Juan, 21-dic-2026: «semiredondos, calculando con gran precisión»):** botones, campos, desplegables y pestañas son SIEMPRE semiredondos (ninguno `rounded-full`). El radio sale de la ALTURA con una sola regla: radio ≈ 1/3 de la altura (0,28–0,40), escogido de la escala existente (`--radius` = 14 px: `sm` 8,4 · `md` 11,2 · `lg` 14 · `xl` 19,6 · `2xl` 25,2), sin valores arbitrarios:

| Altura | Se usa en | Radio | Proporción |
|---|---|---|---|
| 24 px | `xs`, `icon-xs` | `rounded-sm` (8,4) | 0,35 |
| 28 px | `sm`, `icon-sm`, desplegable `sm` | `rounded-sm` (8,4) | 0,30 |
| 32 px | campos densos, `NativeSelect`, `Select`, `InputGroup` | `rounded-md` (11,2) | 0,35 |
| 36 px | botón y campo por defecto, `icon`, pestañas, buscador de la barra lateral | `rounded-md` (11,2) | 0,31 |
| 40 px | `icon-lg` | `rounded-lg` (14) | 0,35 |
| 44 px | `xl`, buscador y filtros flotantes, selector de cuenta | `rounded-lg` (14) | 0,32 |
| multilínea | `Textarea` | `rounded-lg` (14) | — |

**Anidados (concéntricos):** el radio de lo de adentro = radio de lo de afuera − el relleno entre ambos (p. ej. contenedor de opciones `rounded-lg` con relleno de 4 px → opciones `rounded-md`; `Tile` 25 px con relleno de 12 px → controles dentro `rounded-md`/`lg`). Contenedores (`Tile`, paneles, cápsulas, diálogos): `rounded-2xl`. Un control nuevo escoge su fila de esta tabla por su altura; no se inventan radios.

**Alturas de control:** 32 px (`h-8`, denso), 36 px (`h-9`, por defecto), **44 px (`h-11`)**: campo de búsqueda y su botón de filtros, en **todos** los anchos (el campo y el botón miden lo mismo, `size-11`). Objetivo táctil mínimo 44 px (ampliando el área, no el texto).

**Texto:** `text-xs`, `text-sm` (cuerpo), `text-base`, `text-lg font-medium`; títulos grandes solo `display-title`.

## 3. Capas de superficie (solo tema oscuro; sin bordes para separar)
`background` (la página) → `card` (panel o cápsula grande) → `muted` (tarjeta o caja **dentro** de un panel) → `accent` (hover y elemento activo).
- Una superficie se apoya en la de abajo; si una caja va dentro de un panel `card`, es `muted`; si va dentro de la página, es `card`/`muted` según el nivel.
- Un contenedor **nunca** lleva borde ni sombra para separarse: se separa por el cambio de capa y por el espacio.
- Los menús y diálogos flotantes sí conservan su borde tenue (necesitan separarse de lo que tapan).

### Cristal (decidido con Juan el 21-dic-2026)
Lo que flota sobre contenido que se desplaza —hoy solo el buscador y su botón de filtros en móvil y tableta— usa `GLASS` (`lib/layout.ts`): fondo del tema al 60 % + `backdrop-blur-xl` + `backdrop-saturate-150`, para que se lea sobre cualquier tarjeta. Investigado: el desenfoque con saturación funciona en Safari y Chrome; el «liquid glass» con refracción (filtros SVG dentro de `backdrop-filter`) no lo soporta Safari, así que no se usa. Nada más flota con cristal sin una decisión nueva aquí.

## 4. Estructura de la app en escritorio (≥ 1280 px)
```
[ Barra lateral 15,4 rem (246 px; +10 % pedido por Juan el 21-dic-2026), sin fondo ] [ Lista 3/11, sin cápsula ] [ Detalle 8/11, cápsula `card` ]
```
- Margen exterior y separación entre columnas: **8 px** (`gap-2`/`p-2`) — arriba, abajo y a los lados, igual.
- La barra lateral es siempre abierta (no se colapsa), transparente y sin borde.
- Cada columna hace su propio scroll **sin barra visible** (`no-scrollbar`). El scroll llega hasta el borde de la pantalla: el aire de 8 px de arriba y de abajo es relleno DENTRO de lo que se desplaza (`pt-2` y `FLOATING_CLEARANCE`), no margen del contenedor; así, al hacer scroll, las tarjetas pasan hasta el borde y en reposo se ve el aire (Juan, 21-dic-2026). El panel de detalle no se desplaza como lista: lleva su propio margen `my-2`.
- **Escritorio: el buscador vive en la barra lateral** (debajo del logo, `SearchBar variant="sidebar"`: 36 px, fondo y borde apenas distintos del de la app, `rounded-xl`) y cambia de texto y de alcance según la vista (Ofertas, Guardados, Fuentes, Registros). «Filtros» es una fila de «Explorar» (con el número de filtros activos) y solo aparece en Ofertas. **Móvil y tableta (decisión del 21-dic-2026, sustituye a la del buscador flotante):** misma estructura que el escritorio, adaptada al pulgar. Arriba: marca, «Agregar» y la cuenta; debajo, el buscador pegado arriba (con «Filtros» en Ofertas). Abajo: barra de navegación con las mismas vistas que la barra lateral (`NAV_VIEWS`, una sola lista) y «Más», que abre las filas de «Perfil», «Registros» y las categorías. Detalle en §«App instalable en el móvil (PWA)».
- Móvil y tableta: una columna; la tarjeta abre otra pantalla (`/ofertas/[id]`, `/mis-ofertas/[id]`).

### Barra lateral (decidido con Juan el 21-dic-2026, referente ElevenLabs)
- Orden: marca → **buscador** → grupos → **selector de cuenta en el extremo inferior** (`AccountMenu wide`: iniciales, nombre, correo y flecha ⇅; el menú se abre hacia arriba). «Agregar» es la primera fila de Explorar (como «New chat» del referente), no un botón aparte.
- Grupos con título `text-xs` (24 px de alto): **Explorar** (Ofertas, Guardados, Fuentes), **Tu espacio** (Mis ofertas, Alertas, Notificaciones), **Perfil** (Your resume, CV, Ajustes), **Tus categorías**.
- Medidas: filas `h-8` (32 px) separadas 4 px; título y su primera fila 4 px; entre grupos 16 px; relleno de la barra 8 px. Todo con el componente `NavGroup`.
- Arriba del selector de cuenta, `NextSync` (`components/jobs/next-sync.tsx`): una sola fila en píldora (`h-9`, `rounded-full`, `bg-muted`, como «Getting started · 1 of 5» del referente): anillo de avance, «Próxima actualización» y a la derecha «1 h 12 min»; durante los ~10 min de la corrida, «Actualizando ofertas» con `Spinner`. El horario sale de `lib/sync-clock.ts` (cada 3 h, minuto 17 UTC, el cron de Supabase).
- Varias cuentas: ver «Pendiente» (requiere decisión de producto; Supabase no mantiene dos sesiones a la vez).

### La tarjeta de lista (anatomía «C», decidida con Juan el 28-dic-2026)
Antes eran seis filas de 188 px; la primera «C» (76 px, con recuadro de ícono) se sintió corta (Juan, 28-dic-2026). Ahora **todo va a la izquierda y sin recuadro**; el relleno es `p-3` y la tarjeta `rounded-xl`. De arriba abajo:
1. **Insignias** (`Badge`, `h-5`): primero las marcas de estado con nombre (cerrada, fantasma, tuya, selección, nueva; las dos más importantes, y «+N» con el detalle al pasar el cursor) y después la **fecha** (no sale si ya hay «Nueva», que implica «últimas 48 horas»; formato «02 Oct, 2026»; «Hoy» y «Ayer» si es reciente; `badgeDate` en `lib/jobs/facts.ts`). En tarjetas sin marca de estado (directorio) sale el tipo («Directorio») con su ícono.
2. Título (hasta 2 líneas; el completo está en el detalle).
3. Quién · dónde (`text-xs`, gris).
4. Etiquetas de una línea, **solo las que distinguen una oferta de otra** (Juan, 28-dic-2026, carga cognitiva): modalidad, nivel, contrato si no es «Tiempo completo» y hasta 2 habilidades; en guardadas, solo «Sin verificar» y «Con nota» (nunca «Vigente» ni «Desde un enlace», que eran iguales en todas). Las que no caben se esconden (no se parten).
5. Pie (solo si hay datos): dato clave (salario, en blanco) · encaje.

**Huecos y reemplazos** (nunca texto de relleno; un hueco vacío se omite y la línea sigue):
- Quién: empresa → sitio del enlace → fuente. Dónde: ciudad · modalidad → modalidad → nada.
- Dato clave: salario → nivel · contrato → experiencia → nada. Fecha: publicada hace… → «guardada hace…».
- Insignias de estado (prioridad): cerrada → posible fantasma → agregada por ti / alerta → Selección Sooosh → nueva; sin ninguna, el tipo de tarjeta si lo tiene.

**Radios**: sin recuadro interior ya no hay radio concéntrico que calcular en la tarjeta; si se vuelve a meter un elemento con fondo dentro (p. ej. un recuadro), se aplica radio de adentro = radio de afuera − relleno (`xl` 19,6 − 12 = 7,6 ≈ `sm` 8,4). El enlace que la envuelve (`TILE_TRIGGER`) y el deslizar-para-guardar usan el mismo `rounded-xl`.

### Guardados y Fuentes (mismo esquema que Ofertas)
En escritorio las tres vistas son lista vertical a la izquierda y detalle a la derecha (`MasterDetail`, `components/layout/master-detail.tsx`). El primer elemento llega seleccionado. Guardados: ofertas y, debajo, empresas que sigues; el detalle es el de la oferta o la ficha de la empresa. Fuentes: «Portales» y «Empresas» como dos grupos con título; el detalle es la ficha del portal (estado, tendencia, historial) o de la empresa. En móvil y tableta se mantiene la cuadrícula y la ficha en ventana.

## 5. Componentes de estructura (un solo sitio por cosa)
| Pieza | Archivo | Regla |
|---|---|---|
| Tarjeta de lista | `components/tile.tsx` | única tarjeta de ofertas, guardados, fuentes; anatomía C, radio xl, relleno p-2, `muted` |
| Íconos | `components/icons.tsx` | TODOS son de Hugeicons (gratuito, MIT); un solo archivo decide cuál va en cada caso; se importan de `@/components/icons`, nunca de `@hugeicons/*` |
| Ancho de páginas con «volver» | `components/common/page-shell.tsx` | `narrow` / `medium` / `wide` |
| Detalle de oferta | `components/offers/offer-page.tsx` (`embedded` en el panel) | la misma vista en página y en panel |
| Panel de filtros | `components/jobs/search-filters-sheet.tsx` | drawer derecho, espaciado de drawers de `CLAUDE.md` |
| Barra lateral | `components/jobs/app-sidebar.tsx` | ítems `SidebarMenuButton`, sin colores propios |
| Registros de actualización | `components/logs/run-log.tsx` (`/registros`) | una caja `muted` por corrida; un paso por fuente con el `Trace` de shadcn; el detalle va en filas «nombre · valor» |
| Buscador flotante | `components/jobs/floating-search.tsx` | movimiento de `lib/motion.ts` |

## 6. Deuda de consistencia (auditoría del 20-dic-2026)
**Resuelto el mismo día** en la pantalla de ofertas:
1. Campo de búsqueda y botón de filtros: 44 px en todos los anchos → `SearchBar` (`components/jobs/search-bar.tsx`). El botón de filtros hace pareja con el campo (`rounded-full`); los demás botones de solo ícono siguen `rounded-lg`.
2. Aire de la barra flotante y del aviso de privacidad → `FLOATING_CLEARANCE` y `CONSENT_CLEARANCE` en `lib/layout.ts`.
3. Rellenos: shell 8 px; panel 16 px (detalle embebido y su barra de acciones, estado de error).
4. Estructura sacada de `job-search.tsx`: `DesktopShell` (`desktop-shell.tsx`), `SearchBar`, `Panel`.
5. Un solo panel: `Panel` (`components/layout/panel.tsx`); la lista ya no va en cápsula.

**Pendiente:**
- Mis ofertas, Your resume, Ajustes, Alertas y Notificaciones siguen con barra superior propia (llevarlas a `DesktopShell`).
- `job-search.tsx` aún concentra estado de búsqueda, filtros y paginación (~480 líneas): extraer un hook `useJobSearch`.
- Guardados y Fuentes en cuadrícula en escritorio: decidir si pasan a lista + detalle.

## 7. Lista de revisión antes de entregar una pantalla
- [ ] Todo espacio sale de la escala del §2; ningún `pb-NN` suelto.
- [ ] Cada superficie es de la capa que le toca (§3); ningún borde para separar.
- [ ] Campos y botones del mismo grupo miden lo mismo.
- [ ] Mismo comportamiento y mismas medidas en 375, 768 y 1280 px.
- [ ] Los estados vacío, cargando y error existen y usan los mismos componentes que el resto.
- [ ] Textos en español y cortos (`docs/CONTENT-DESIGN.md`).
- [ ] Se actualizó este documento si se tomó una decisión nueva.

- **Opciones que cuelgan de una vista** (Juan, 21-dic-2026): «Filtros» va como subopción con sangría (`SidebarMenuSub`) debajo de «Ofertas» y solo existe mientras esa vista está activa; entra con `starting:` (opacidad, `blur-sm` y 4 px de desplazamiento, 300 ms, solo con `motion-safe`). Las próximas opciones propias de otra vista siguen este mismo patrón.

- **Guardados y Avisos absorben «Mis ofertas», «Alertas» y «Notificaciones»** (Juan, 21-dic-2026): ya no hay filas que saquen de «Ofertas». **Guardados** gana categorías (grupo «Tus categorías» de la barra: elegir una filtra Guardados con todas sus ofertas, sin importar el origen; «Nueva categoría»; renombrar y eliminar en el encabezado) y, en el detalle de una oferta guardada, «Mover», nota y «Quitar». **Avisos** es una vista más (lista con dos grupos, Notificaciones y Alertas; detalle: la notificación, o la alerta con su editor y sus ofertas). En móvil sus filas abren las páginas de siempre. Las páginas `/mis-ofertas`, `/alertas` y `/notificaciones` siguen existiendo como respaldo.

- **Marcas de las tarjetas** (Juan, 21-dic-2026): siempre en la esquina superior derecha (`TileBadges`, dentro de `Tile`), en fila, con fondo de color y SIN borde; se ven hasta 3 y, si hay más, un «+N»; al pasar el cursor (o enfocar) se abre encima de la tarjeta el detalle de todas. Las agregadas a mano (por ti, mano que ofrece; por Sooosh, apretón de manos) van en rosa pálido (tokens `curated-*`). Las marcas se definen una vez en `components/jobs/tile-marks.ts` (ícono, tono y explicación); una marca nueva se añade ahí. La fecha de la tarjeta pasó abajo a la derecha, junto a la fuente, para dejar libre la esquina.


- **Señal de calidad «Completa» / «Poca información»** (Juan, 31-dic-2026): el puntaje de calidad (`jobs.quality`, `lib/jobs/quality.ts`) se muestra como una insignia neutra, SIN número: «Completa» (70 o más, ícono de círculo con visto) y «Poca información» (menos de 40, ícono de información). Entre 40 y 69 no hay marca (es lo normal). Va AL FINAL de la fila para no desplazar a «Nueva», «Aplica vía mail» ni al encaje; en el detalle dice por qué con las señales que más pesaron (`quality_why`). Las bolsas de talento no llevan «Poca información» (ya tienen la suya). Umbrales en `QUALITY_COMPLETE_FROM` y `QUALITY_POOR_BELOW`.
- **Orden por calidad** (Juan, 31-dic-2026): dentro de cada tramo de fecha del buscador, primero lo de los cargos de interés de la persona; luego las ofertas con información suficiente (puntaje 40 o más) por fecha; AL FINAL del tramo las de «Poca información». Nunca cambia de tramo (una oferta de hoy sigue en «Hoy»). Se apaga con `QUALITY_ORDER` de `lib/jobs/quality.ts`.

- **Marcas en las ofertas guardadas** (Juan, 31-dic-2026): las tarjetas de lo que la persona guardó (Atajo, enlace, texto, alerta o buscador) viven en `tracked_offers` y se dibujan con `SavedOfferTile`, NO con `JobCard`. Llevan las MISMAS marcas que las del buscador, calculadas al dibujar con las reglas de siempre (sin IA, sin tocar la base): «Agregada por ti» o «De tus alertas», «Cerrada», «Posible/Probable oferta fantasma» (con la fecha que dice la oferta), «Bolsa de talento», «Aplica vía mail», «Nueva» (publicada hace menos de 48 h según la propia oferta) y la señal «Completa» / «Poca información» (puntaje calculado con `scoreJob` sobre la oferta guardada). Lo guardado NO pasa por el embudo ni por el tope de 90 días ni por el orden por calidad: esas reglas son del buscador y de la ingesta, nunca de lo que la persona guardó. Función única: `savedBadges` en `components/jobs/saved-offer.tsx`. El detalle de lo guardado (`SavedOfferView`) trae también el aviso de oferta fantasma y «Antes de postular» (país e idioma, con las mismas reglas de `lib/jobs/gates.ts`). Lo cargado por Sooosh (`origin = manual`) nunca baja en el orden ni se marca «Poca información». Pendiente (necesita el CV en la tarjeta): el porcentaje de encaje en la tarjeta de lo guardado; el detalle sí lo muestra.

- **Marca «Bolsa de talento»** (Juan, 31-dic-2026): el aviso general de una empresa para entrar a su base de candidatos (el título dice «Talent Network», «Community», «Talent Pool», «Não encontrou a sua vaga»…; `isTalentPool` de `lib/jobs/quality.ts`) lleva la insignia `talentPoolMark` (ícono de grupo, tono neutro) con el texto «Bolsa de talento». NO se oculta ni se quita: puede ser la única puerta a una empresa; solo se avisa que no es un puesto concreto. Va después de «Curated by Sooosh» y antes de «Aplica vía mail».

- **Marca «Por correo»** (Juan, 30-dic-2026): la oferta que se postula enviando el CV a un correo (uno o varios; `emailsOf` de `lib/jobs/apply.ts`) lleva la insignia `mailMark` (ícono de sobre, rojo igual al de «Nueva») con el texto «Aplica vía mail» en la fila de insignias de arriba del título. Va **antes** de «Nueva» (para que la vean primero: son las que se revisan más rápido) y después de las de estado (cerrada, fantasma, tuya, selección). Una sola definición en `components/jobs/tile-marks.ts`; el detalle dice a qué correo(s). Los correos se detectan al leer la oferta (`detectApply` recibe su texto) y en `scripts/qa/backfill-apply-mail.mjs` para las ya cargadas; solo ~0,2 % de las ofertas del feed publican un correo.

## Receta móvil (auditoría del 21-dic-2026, a 375 px en WebKit)
- Pensar primero en 375 px: lo que no cabe en una fila **se desliza** (`overflow-x-auto no-scrollbar scroll-fade-x`) en vez de centrarse y recortarse por los dos lados. Ejemplo: las cinco vistas de `/ofertas`.
- **Un solo aviso a la vez en el pie.** La franja de privacidad manda; el aviso «¿Es tu equipo personal?» espera a que se responda. Cualquier aviso fijo nuevo se coordina con esos dos.
- Las tarjetas fijas en móvil ocupan lo mínimo: la tarjeta de avance de «Your resume» no muestra la barra de progreso por debajo de `sm`.
- Fechas que se pintan en el servidor llevan zona fija (`America/Bogota`); si no, servidor (UTC) y navegador no coinciden y React falla al hidratar.
- Medición: `node --env-file=.env.local scripts/mobile-audit.mjs <carpeta>` (WebKit, usuario de prueba temporal que siempre se borra; `PAGES=/ofertas,/cv`). Mide desborde horizontal, objetivos pequeños y elementos fuera de pantalla a 375, 768 y 1280 px.


## App instalable en el móvil (PWA) — decisión del 21-dic-2026
Juan pidió una app que se sienta igual en escritorio y en móvil. Reglas:
- **Una sola lista de vistas.** `components/layout/nav-views.ts` (`NAV_VIEWS`) la usan la barra lateral (escritorio) y la barra inferior (móvil). Una vista nueva se agrega ahí y aparece en las dos.
- **Barra inferior** (`components/layout/bottom-nav.tsx`): Ofertas, Guardados, Avisos (con el número de sin leer), Fuentes y «Más». 56 px de alto, ícono + texto `text-xs`, la vista activa en `text-foreground` y el resto en `text-muted-foreground`; fondo del tema con línea superior. Va fija; el contenido deja `pb-24` para no quedar tapado.
- **«Más»** (`components/layout/more-sheet.tsx`, panel inferior de shadcn): Registros, Your resume, Mi CV, Ajustes, categorías, «Buscar en Sooosh» y la cuenta. Mismas filas y mismo orden que la barra lateral.
- **Arriba**: fila de marca (logo, título de la vista, «Agregar» y cuenta) que se va al desplazar, y el buscador **pegado** arriba (44 px) con el botón de «Filtros» solo en Ofertas. Ya no hay buscador flotante ni la fila de pestañas.
- **Sin botón «atrás» en el sistema**: en una app instalada (iPhone) no existe el botón de volver del navegador. Toda pantalla que no sea una vista principal lleva su flecha de volver dentro (`PageShell`, detalle de oferta).
- **Avisos fijos** (franja de privacidad, toasts) se levantan sobre la barra inferior; un solo aviso a la vez.
- **Sin conexión**: el service worker sirve `/offline.html` (en español, con «Reintentar») cuando una navegación falla; no guarda datos de personas en caché.
- **Zonas seguras**: la app no usa `viewport-fit=cover`, así que iOS ya deja el contenido dentro de la zona segura (barra de estado y barra de inicio). Si algún día se cambia, hay que añadir los márgenes.
- Probado con `pnpm audit:movil` (320, 375, 768, 1280 px): sin desborde horizontal.

### Móvil: criterios por componente (Juan, 28-dic-2026: «mobile sigue siendo terrible»)
Fuentes: [WCAG 2.2 criterio 2.5.8](https://www.w3.org/WAI/GL/mobile-a11y-tf/wiki/Proposed_SC_Target_Size) (mínimo AA de 24 px; 44 px es AAA y lo que piden Apple y Material), y [NN/g](https://www.nngroup.com/articles/infinite-scrolling-tips) y [Baymard](https://baymard.com/blog/external-load-more-vs-pagination-vs-infinite-scrolling) (en móvil y en resultados de búsqueda gana el botón «Ver más» sobre el scroll infinito: ya lo usamos). No encontré fuentes fiables sobre «zona del pulgar» ni hojas de filtros; esos criterios salen de lo medido en la app, no de una cita.
Cada pantalla se juzga con estas preguntas; si una respuesta es «no», se corrige antes de dar la pantalla por buena:
1. **¿Se ve lo importante sin desplazarse?** Lista: al menos 5 tarjetas completas en 375 × 667 (la tarjeta mide 76 px). Nada fijo arriba ocupa más de ~100 px.
2. **¿El pulgar llega?** Navegación y acción principal abajo (barra inferior; «Postularme» y «Guardar» en la barra pegada del detalle); lo destructivo, nunca pegado a lo frecuente (8 px de separación como mínimo, 24 px entre bloques).
3. **¿Se toca bien?** Todo objetivo ≥ 44 px con `pointer-coarse:` (el botón amplía su área con `after:`, sin agrandar el dibujo). Los campos de texto usan 16 px (`text-base`) para que iOS no haga zoom al enfocar.
4. **¿Se filtra a un toque?** Los filtros que más se usan al buscar trabajo (Remoto, Híbrido, Con salario) van como interruptores visibles sobre la lista (`QuickFilters`); el panel de filtros queda para el resto. Cada interruptor lleva `aria-pressed`.
5. **¿Se entiende qué cambió?** «N nuevas desde tu última visita · Ver» y la línea «Visto hasta aquí»; las agregadas por la persona se mezclan por fecha, no se clavan arriba.
6. **¿Sin texto de relleno?** Los huecos se omiten (ver «La tarjeta de lista»). Un estado vacío dice qué hacer, no solo que no hay nada.
7. **¿Se puede leer sin color y sin movimiento?** Estado con ícono y texto, no solo color; `prefers-reduced-motion` respetado.
Lo que NO se puede medir sin la mirada de Juan (jerarquía, ritmo, «se siente apretado») queda en la lista «Para revisar» de cada entrega.

### Lo que aprendimos de la investigación (21-dic-2026)
Fuentes: guías de Apple (barras de pestañas), Material/Android (objetivos táctiles y navegación compacta), web.dev y guías de PWA en iOS. Los resultados sobre apps de empleo fueron escasos y genéricos: no se copió ninguna app concreta.
- **Barra de pestañas**: lo mínimo necesario, hasta 5 en iPhone; lo que sobra va en «Más». Solo navegación, nunca acciones. (Hoy: 4 + «Más».)
- **Objetivos táctiles**: 44 pt en iOS, 48 dp en Android, con 8 de separación como mínimo. Se mantiene 44 px con `pointer-coarse:` y `gap-2`.
- **Pantallas de arranque**: iOS no las toma del manifiesto; sin ellas hay un destello blanco. Se generan con `scripts/make-splash.mjs` (fondo del tema + logo) en `public/splash/` y `lib/pwa-splash.ts`. Una por tamaño de iPhone; si sale un modelo nuevo, se agrega a la lista del script.
- **iOS instalada**: no hay «tirar para actualizar» ni botón atrás del navegador, y el gesto de volver desde el borde no se puede apagar. Por eso no se diseña ningún gesto horizontal desde el borde, y toda pantalla interna lleva su flecha de volver.
- **Zonas seguras**: sin `viewport-fit=cover` el contenido ya queda dentro de la zona segura (barra de estado y barra de inicio). Si se cambia, hay que añadir `env(safe-area-inset-*)`.
- **Tarjeta de lista en una columna** (`< sm`): las filas vacías (descripción, dato) no se reservan: la tarjeta mide lo que tiene. Desde `sm`, con cuadrícula, siguen las seis filas fijas para alinear. Pendiente de la revisión de Juan: si prefiere la altura fija también en móvil.
- **Franja de privacidad**: en móvil, texto `text-xs` y menos relleno (no tapa más de una sexta parte de la pantalla).
- **Estados vacíos**: siempre con `Empty` (ícono, título, una línea con la acción), nunca un párrafo suelto ni una pantalla en blanco.

### Gestos y movimiento en móvil (21-dic-2026)
- **Deslizar la tarjeta de oferta a la izquierda** = guardar o quitar de guardadas (`components/motion/swipe-to-save.tsx`). Solo con dedo (`pointer: coarse`), umbral 80 px, aviso con «Deshacer». Solo a la izquierda porque desde el borde izquierdo iOS usa «volver». Hace lo mismo que el botón del detalle (ambos usan `saveAction`, `lib/profile/job-actions.ts`). Con «reducir movimiento» no hay gesto.
- **Cambio de vista** (móvil y tableta): el contenido entra con fundido y 4 px de subida en 200 ms (`ENTER` en `job-search.tsx`). En escritorio no.
- **Paneles laterales de filtros y asistentes**: en móvil (`< sm`) son sólidos y sin blur; el cristal solo desde `sm`, donde no cubren casi toda la pantalla.

### Lista de instalabilidad (PWA), verificada en producción el 22-dic-2026
- HTTPS y manifiesto servido sin sesión (`/manifest.webmanifest`, `application/manifest+json`), con `id`, `name`, `short_name`, `start_url`, `scope`, `display: standalone`, colores y `lang: es`.
- Íconos: 192 y 512 (`any`), 512 `maskable` (`scripts/make-maskable.mjs`, logo dentro del 68 % central) y `apple-touch-icon` 180.
- Service worker (`/sw.js`, 200, sin caché larga) registrado al abrir; página `/offline.html` para navegaciones sin internet; nada de datos de personas en caché.
- Android/Chrome: «Compartir» → Sooosh mediante `share_target` (GET a `/guardar`); accesos directos a Guardados y Avisos. Sin bloqueo de orientación.
- iOS: `apple-mobile-web-app-capable`, título, barra de estado, 11 pantallas de arranque, color de tema.
- Campos: todo `input` de 16 px en móvil (iOS hace zoom al enfocar uno menor); `NativeSelect` lleva `pointer-coarse:text-base`.
- Sin CSP que bloquee el service worker (`worker-src` no se restringe).
- **No verificable desde aquí:** el aviso de instalación de Chrome/Edge y la instalación real en iPhone. Falta `screenshots` en el manifiesto a propósito: haría falta capturar la app con datos reales de una cuenta, y no se usan datos de prueba.

### Auditoría de diseño y accesibilidad, 22-dic-2026
Método: capturas a 375 px de 12 pantallas con datos de prueba + `AXE=1 pnpm audit:movil` (axe-core dentro de WebKit; nunca Chromium) + objetivos táctiles.
- Corregido: «Más» con título alineado a la izquierda como sus filas; Avisos vacío con un solo `Empty` y «Crear alerta»; Registros: nombre completo de la fuente (sin «…») y datos en su línea en móvil, flechas alineadas, contraste de la descripción y de la insignia de error, filas de 44 px con dedo; marcador de fecha de la lista como `h2` (orden de encabezados); «Mis ofertas» vuelve a Guardados.
- Axe en Ajustes, CV, Mis ofertas, Notificaciones: sin violaciones. Quedan 2 avisos «moderados» de regiones (la barra fija «Postular» y el encabezado del diálogo de privacidad fuera de un landmark).
- Regla: nada de `text-muted-foreground/70` o similares sobre `bg-muted` (no llega a 4,5:1).
- **Decisiones de Juan (22-dic-2026):** la app instalada abre en `/ofertas` (`start_url`; el `id` sigue en `/`); «Mis ofertas» (`/mis-ofertas`) redirige a Guardados y el menú de la cuenta dice «Guardados». El detalle de una oferta guardada sigue en `/mis-ofertas/[id]`.

## Móvil: cabecera de «Ofertas», súper buscador y menú (Juan, 28-dic-2026)
- **Sin barra inferior ni logo ni «+».** Primero la fila de títulos (`components/layout/title-rail.tsx`): los títulos de todas las secciones (Ofertas, Guardados, Avisos, Fuentes, Registros, Your resume, Ajustes) en una fila que se desplaza de lado, `text-4xl`/`sm:text-5xl` `font-semibold`; el actual en `text-foreground` y los demás en `text-foreground/30` (cerca del fondo, a pedido de Juan); tocar uno carga su contenido DEBAJO, sin abrir otra página (en el móvil «Your resume» y «Ajustes» son pestañas de `/ofertas`: `?tab=resume` y `?tab=ajustes`; Ajustes se arma en el servidor solo cuando la dirección lo pide, `SettingsContent`). Reglas del desplazamiento: solo horizontal (`overflow-y-hidden`), `overscroll-x-contain`, imanes `snap-proximity`, SIN `touch-action` (no bloquea el gesto vertical), sangrado a todo el ancho, objetivos de 44 px, `gap-4`, el título actual se lleva al inicio sin mover la página. Prueba: `scripts/qa/title-rail.mjs`. El menú de los tres puntos conserva «Ir a». El total («5.514 ofertas») es la primera línea de la lista, no va en la cabecera; sin pestañas ni rótulos de fecha («Últimas 24 horas») en el móvil.
- **Súper buscador** (`components/jobs/super-search.tsx`): `InputGroup` de shadcn **sin borde**, fondo sólido `bg-accent`, `h-12`, `rounded-2xl`; filtra mientras se escribe; a la derecha tres puntos que abren el menú. Sin punto de color: los pendientes (filtros, avisos) solo se dicen en el nombre accesible del botón.
- **`DockedSearch`**: lo único fijo al pie es el buscador (`h-14`, `inset-x-4` = 16 px a los lados, `bottom-4`, fondo `bg-accent/80` con `backdrop-blur-xl`). La posición se **deriva** de dónde está su hueco en la pantalla (histéresis 8/24 px) y se recalcula con scroll, `ResizeObserver`, giro, cambio de vista (`resetKey`) y al soltar el foco; nunca se guarda un estado que se arrastre (así no queda el hueco vacío al cambiar de vista estando abajo). Un `filter` en el contenedor anula el `backdrop-filter` del hijo: la animación termina con `filter: none`. Regresión: `node --env-file=.env.local scripts/qa/dock-search.mjs`. Nota: el WebKit de Playwright no dibuja `backdrop-filter` en capturas; se verifica por el estilo calculado.
  Detalle: Al salir su hueco de la pantalla baja con resorte corto y desenfoque que se aclara (sin `scale`); arriba queda su hueco. Vuelve arriba al regresar al inicio, salvo que haya texto o foco (para no cerrar el teclado). Con «reducir movimiento» solo cambia de sitio.
- **Menú** (`components/layout/more-sheet.tsx`, receta de «listas agrupadas» de iOS Ajustes): asa de arrastre (`mt-3`), título solo para lectores de pantalla, contenido con `p-4 pt-6`; grupos «Ir a», «Acciones», «Tu perfil», «Categorías» separados 24 px (`gap-6`); rótulo `text-xs` a 8 px de su pastilla; pastilla `rounded-xl bg-background p-1` con filas `Item` de shadcn de 48 px (`min-h-12`, `rounded-lg`, radios concéntricos); filas con ícono, nombre y a la derecha un dato (contador de avisos, filtros activos, marca de vista actual); separadores de línea fina con 12 px de margen. Todo nuevo del menú sigue esta receta.

## Cargador único y botones táctiles (Juan, 28-dic-2026)
- **Un solo cargador** en toda la app: `PageLoader` (`components/common/page-loader.tsx`) = spinner + frase que cambia + porcentaje (`ProgressLine`), centrado en el espacio donde sale (`size="page"` llena el alto; `size="block"` para una espera dentro de una tarjeta). Lo usan la lista de ofertas (`SearchLoading`), todos los `Suspense` de las páginas y las esperas de bloque. **Prohibidos los esqueletos y cualquier otro cargador**: `ListSkeleton`, `LoadingState` (puntos + frase), `DotLoader` y `MatrixLoader` fueron retirados (una prueba, `tests/single-loader.test.tsx`, lo vigila). Una tarea de IA en curso muestra el `Spinner` + las frases reales (`AiStage`, `StatusLine`). Dentro de un botón que trabaja sigue el `Spinner` de shadcn (es el mismo ícono). Las etapas de una tarea larga de IA (`components/ai/*`) conservan su línea de tiempo.
- **Botones táctiles más grandes** (`pointer-coarse`, o sea móvil y tableta): normal 48 px con `text-base` e íconos de 20 px; `sm` 44 px; `xs` 36 px; `xl` 56 px; solo ícono 48 / 44 / 36 / 48 px. Los campos (`Input`, `NativeSelect`, `InputGroup`, `CompactSelect`) y las pestañas de píldora miden 48 px para alinear con los botones de al lado. No se fijan alturas `pointer-coarse:h-*` en cada botón: se confía en el tamaño.

## Tarjeta de lista plana y detalle en panel (móvil y tableta; Juan, 28-dic-2026)
- La tarjeta (`Tile`) no lleva fondo ni relleno por debajo de `xl`: solo una línea divisora tenue (`border-b border-foreground/5`) y `py-4`. Desde `xl` (escritorio) vuelve la tarjeta con fondo `bg-muted`. La lista es de una sola columna hasta `xl`.
- Anatomía (de arriba a abajo): título (`text-xl font-semibold`, hasta 2 líneas; en escritorio `text-sm font-medium`) · quién y dónde · UNA fila con TODAS las insignias juntas (estado, fecha —siempre visible— y etiquetas; máx. 4 etiquetas; pasa a otra línea si no caben) · pie con el dato clave y el encaje.
- Las etiquetas y la fecha llevan `bg-muted` (en escritorio `bg-background`, porque van sobre la tarjeta).
- Tocar una tarjeta de «Ofertas» en móvil abre su detalle completo en un panel inferior (`components/jobs/offer-drawer.tsx`, el mismo `DetailPanel` del escritorio), sin salir de la lista.

### Contenido de la tarjeta de oferta (Juan, 28-dic-2026)
- Orden: **empresa** (arriba del título) · título · hasta **2 líneas de descripción** (`cardSummary`, texto literal de la oferta) · insignias juntas: estado, fecha, **salario** (acento), nivel, **años de experiencia**, modalidad, contrato, lugar (máx. 2 países +N) y habilidades.
- El título se limpia al leer la oferta (`lib/jobs/title.ts`, `refineTitle`): sin códigos internos, frases de reclutador, requisitos ni modalidad pegados; lo que sobra va a su insignia. `scripts/backfill-quality.mjs` aplica lo mismo a lo ya guardado (en seco, `--apply --backup`, `--restore`).

## Detalle de oferta en drawer, barra fija y «Tu semana» (29-dic-2026)
- **Toda oferta se abre en el drawer del detalle** (móvil y tableta, < `xl`), en cualquier pestaña: se usa `useOfferDrawer` (`components/jobs/use-offer-drawer.tsx`) o `OfferDrawer`; una lista nueva con ofertas NO enlaza a otra página. Antes Guardados, Avisos y las alertas enlazaban a `/ofertas/[id]` o `/mis-ofertas/[id]`.
- **Barra fija de abajo** (`OfferActionBar`): guardar y enlace como íconos + las vías de postular con texto corto (`applyShort`: «En LinkedIn», «Por correo», «Formulario», «En el sitio», «Ver oferta»). «Adaptar mi CV» queda en el contenido. En escritorio (`xl`) el detalle conserva su barra superior y la columna izquierda.
- **Drawer sobre drawer**: el asistente de correo (`ApplyEmailPanel`) se monta DENTRO del detalle, así el `Drawer` de shadcn lo anida solo (el detalle queda detrás y reaparece al cerrarlo).
- **«Tu semana»** (`WeekCard`): plegable (se recuerda en este navegador), plegada deja tres cifras (cierran pronto, cerraron, sin decidir); desplegada, filas con columna de tiempo («hoy», «3 d») y «Ver N más».

## Orden de «Guardados» y jalar para recargar (29-dic-2026)
- **Orden**: lo último que guardaste, primero (`savedAt`, o `marks.at` para las del buscador), NO la fecha de publicación (es manual y poco fiable). Cada tarjeta muestra las dos fechas: insignia «Guardada hoy» y una etiqueta «Publicada …» (`savedWhen` / `postedWhen` en `lib/jobs/facts.ts`).
- **Jalar hacia abajo para recargar** (`components/pwa/pull-to-refresh.tsx`): solo en la app instalada (`display-mode: standalone`, puntero táctil); solo si la página está arriba del todo, el gesto es más vertical que horizontal y el toque no empezó en un drawer, diálogo, `data-no-ptr`, ni campo de texto. Cada pantalla con datos registra su recarga con `onPullRefresh` (`lib/client/pull-refresh.ts`); hoy: la búsqueda y Guardados, más `router.refresh()` para lo del servidor. En Safari normal ya existe el gesto nativo y no se duplica. Un carrusel horizontal nuevo debe llevar `data-no-ptr`.

## «Nuevas desde tu última visita» (29-dic-2026)
- Las nuevas son las que ENTRARON a Sooosh (`created_at`) después de tu última visita, no por su fecha de publicación; el número lo cuenta el servidor (`newCount` en `/api/search` con `since`), no solo las ya cargadas. Antes decía «5» cuando entraron 44 (se contaba sobre la primera página y por fecha de publicación).
- Es un botón de solo texto blanco con brillo (`ShineText`; Juan descartó el dorado), sin subrayado. Al tocarlo la lista pasa a mostrar solo esas (`onlyNew`), con la animación de altas y bajas de la lista; «Ver todas» vuelve.
- Una insignia con texto de datos (países, ciudades) siempre lleva `max-w-full` y el texto en `<span className="truncate">`: es lo que ensanchó la página en Ofertas y Fuentes. `scripts/qa/mobile-look.mjs` ahora reporta `desborda` y `scrollHorizontal` por pantalla.

## Tramos por día en Ofertas (29-dic-2026)
- La lista empieza con lo que entró a Sooosh (`created_at`), en este orden: «Encontradas hoy · N · hasta las H:MM» (desde las 00:00 del aparato), «Ayer», «Esta semana», «Semana pasada», «Este mes» y «Mes pasado» (`lib/jobs/day-sections.ts`, tramos contiguos; los vacíos no se muestran). Solo hasta ahí: lo demás sigue como «Más antiguas», en la lista normal, sin repetir ninguna.
- Se piden aparte (`ranges` en `/api/search`: sin caché, hoy hasta 300 y los demás 100, nunca más de 70 días atrás) y se repiten al entrar, al volver a la app (visibilidad, foco, `pageshow`, `online`), al jalar para recargar y cada 5 min con la pantalla a la vista.
- No dependen de «Para mí» (antes lo escondía); no aparecen con texto de búsqueda, orden por encaje, «solo guardadas» ni en «solo nuevas».

## «Tu semana» en drawer (29-dic-2026)
- Cada sección (Cierran pronto, Ya cerraron, Guardadas, Guardadas hace tiempo) es plegable (`Collapsible`): título + insignia con la cantidad a su lado y el chevron al extremo derecho. Dentro van las mismas tarjetas de oferta de la lista (`SavedOfferTile`); las cerradas con título rojo, tarjeta opaca y «Cerró hace N días».

## Ajustes como lista de filas (Juan, 30-dic-2026: «carga cognitiva altísima»)
- **Problema:** 13 secciones abiertas en un solo scroll (~30 controles), ordenadas por añadidura: lo de una sola vez (atajo, asistente, extensión) mezclado con lo diario, lo destructivo a la vista y la administración al final.
- **Regla:** una pantalla de configuración es una **lista corta de filas agrupadas** (`components/common/grouped-list.tsx`, la misma receta del menú «Más»); nada está abierto. La fila muestra nombre y un dato a la derecha; al tocarla abre su contenido en `ResponsiveSheet` (ventana en escritorio, panel inferior en el móvil; `components/settings/settings-hub.tsx`). Una fila con `href` navega. Lo destructivo vive detrás de una fila y de una confirmación. Presupuesto: ≤ 6 grupos y ≤ 12 filas; una sección nueva es una fila nueva en el grupo que le toca, nunca un bloque abierto.
- **Grupos:** Tú (perfil, salario, historias) · Tu CV · Conectar (extensión, atajo, asistente, LinkedIn) · Avisos · Cuenta y seguridad (sesión y dispositivos, tus datos) · Administración (solo si la cuenta está en `ADMIN_EMAILS`: fuentes, reglas de cargos, cargar ofertas).
- **Guardado:** el perfil guarda con «Guardar cambios» pegado al pie de su hoja (dice «Sin cambios», «Cambios sin guardar» o «Guardando…»); cerrar la hoja descarta lo no guardado. Las demás hojas guardan al elegir, como antes.
- Siguiente: aplicar el mismo criterio pestaña por pestaña (Your resume, Ofertas, Guardados…).

### «Your resume» en filas plegables (Juan, 30-dic-2026)
- Las 10 secciones eran un formulario larguísimo siempre abierto. Ahora son **filas plegables** en 3 grupos (`ListGroup`: «Quién eres», «Tu trayectoria», «Más secciones»); cerrada, cada fila muestra su nombre y una línea de resumen (`lib/cv/section-summary.ts`: «3 cargos · 2 empresas», «Falta tu nombre»); abierta, su descripción y sus campos (`components/cv/resume-section.tsx`).
- Por construcción los campos **siguen montados** al cerrar (`Collapse`, `inert`): guardan sus valores y la tarjeta de avance, el guardado automático y la validación llegan a ellos. La fila escucha `resume-reveal` (el evento de `revealField`) y se abre sola si el campo pedido está dentro.
- Por defecto todo cerrado; la tarjeta «Continúa con…» abre la fila que toca.

## Criterios generales (Juan, 30-dic-2026): minimalismo en elementos, maximalismo en tamaños y espacios
Dos principios que mandan sobre cualquier pantalla. Se aplican pestaña por pestaña (primero Ajustes y Your resume).
1. **Minimalismo en la cantidad de elementos.** Solo lo básico y vital: si algo no es estrictamente necesario, se quita (no se «llena» una pantalla por si acaso). Antes de agregar un elemento: ¿qué pierde la persona si no está?
2. **Maximalismo en tamaños y espacios.** Pocos elementos, grandes y con aire: texto de cuerpo 16 px, filas y botones de 48 px (`min-h-12`), títulos de sección y de hoja IGUAL de grandes que los de la barra de títulos (`text-4xl font-semibold tracking-tight`, Juan, 30-dic-2026, segunda pasada), 40 px (`gap-10`) entre secciones.
- **Ancho:** el contenido usa **todo el ancho disponible** (junto a la barra lateral, con solo el margen lateral). Los tres anchos de `PageShell` (`narrow`/`medium`/`wide`) pasan a ser `max-w-none`; los campos ocupan todo el ancho de su columna.
- **Secciones:** toda sección lleva **título grande (`text-4xl font-semibold`) y una descripción** (`text-base text-muted-foreground`, una línea). Lo da `ListGroup` (`label` + `description`).
- **Barra superior fija** (Juan, 30-dic-2026): en el móvil la fila de títulos (`TitleRail`) queda `sticky top-0` con fondo sólido en TODAS las pestañas; el buscador de debajo conserva su comportamiento (baja al pie al desplazarse). La línea divisora bajo la barra se probó y se quitó el mismo día: no se pone.
- **Drawers y hojas:** sin barras de scroll (`no-scrollbar` en toda zona con `overflow-y-auto`) y **todo alineado a la izquierda** (la cabecera del `Drawer` ya no se centra).
- **Íconos:** solo los esenciales: cerrar (X), volver, buscar, el chevron de una fila que abre algo y los de estado (check, alerta, cargando). Nada de íconos decorativos en filas, botones con texto ni encabezados.
- Pendiente de aplicar pestaña por pestaña: cuerpo de 16 px en controles de shadcn (hoy `text-sm`), íconos de la barra lateral y de los demás menús.

### Segunda pasada (Juan, 30-dic-2026): margen único, drawers con una sola anatomía y navegación en drawers
Todo lo demás está en `docs/PRINCIPIOS-UX.md` (léelo antes de diseñar). Reglas nuevas:
- **Margen lateral único `PAGE_GUTTER` = `px-4` (16 px)** en toda pantalla móvil (`lib/layout.ts`). Antes «Ofertas» usaba `px-2` y «Ajustes» sumaba `px-2` + 4 px de la pastilla + 12 px de la fila: el texto de una lista arrancaba a 8 px del borde y el de otra a 24 px. Ahora títulos, listas planas y pastillas arrancan en el mismo x que la barra de títulos.
- **Drawers**: una sola anatomía, en `components/ui/drawer.tsx`: `DrawerContent` pone el **asa** sola en las hojas inferiores (ninguna hoja dibuja la suya); `DrawerBody` / `DRAWER_BODY` es la zona con scroll estándar (`px-4 pt-6 pb-6`, 40 px entre bloques, sin barras ni scroll horizontal); `DrawerTitle`/`DialogTitle` son `text-4xl font-semibold`, `DrawerDescription` es `text-base`; `DrawerHeader` no lleva relleno propio. `ResponsiveSheet` ya envuelve su contenido en esa zona: quien lo usa NO crea otra con scroll.
- **Navegación**: lo que se «abre» o «configura» va en drawer, no en una página nueva. Banco de historias ya vive dentro de Ajustes.

### Ajustes: la cuadrícula se descartó (Juan, 30-dic-2026)
Se probó una cuadrícula de 3 tarjetas con URL por sección y no gustó: **Ajustes vuelve a ser lista de filas agrupadas en secciones** (cada fila abre su hoja). Se conserva de esa prueba: las listas (`ListGroup`/`ListRow`) **no llevan pastilla ni sangría lateral** (`px-0`, separadas por la línea gris tenue `bg-foreground/5`), y el contenido de una fila plegable de «Your resume» arranca en el mismo borde que su título.

- **Feed de Ofertas: sin textos sueltos, tandas y píldora** (Juan, 30-dic-2026): bajo el buscador no hay contadores ni rótulos de estado; lo primero es «Encontradas hoy · N · hasta las…». Quitados: «N ofertas» (el total vive en la insignia del título y en la hoja de filtros), «Agregadas por ti · N de M» (cada una lleva su insignia rosa; arriba solo van las agregadas en las últimas 24 h, el resto está en «Guardados») y «N nuevas desde tu última visita» (era un filtro y no lo que se esperaba). Lo que llega con la app abierta (al volver a ella o cada 5 minutos) NO mueve la lista: aparece «↑ N nuevas ofertas»: en **móvil**, una barra roja (`RED_SOLID_STYLE`, como «Nueva») pegada al borde de abajo, sin margen y de lado a lado (`fixed inset-x-0 bottom-0`, 44 px de alto, sin radio); el buscador, si está flotando al pie, se sube sobre ella (`bottom-15` = 44 px de la barra + 16 px de margen, vía `bottomClass` de `DockedSearch`); en **escritorio**, una píldora fija arriba de la lista. Al tocarla se suman arriba, en «Encontradas hoy», y la lista sube. La insignia «Nueva» de las tarjetas usa `brand-red`. La lista se dibuja **por tandas de 40** (`RENDER_STEP`) y suma otra al acercarse al final (con todo dibujado eran ~560 tarjetas y ~14.500 elementos). `JobCard` es `memo` y recibe funciones estables.
- **Feed por perfil y fallo visible** (Juan, 31-dic-2026): dentro de cada tramo («Encontradas hoy», «Ayer»…) van primero las ofertas de las familias de cargo que la persona eligió en su perfil (`familiesOfInterests`, `lib/jobs/interests.ts`), y luego el resto por fecha; sin cargos reconocidos, todo por fecha como antes. Si «Encontradas hoy» no carga se dice («No pudimos cargar lo de hoy.» + «Reintentar»), ya no falla en silencio.
- **Insignia del total en la barra de títulos (móvil)** (Juan, 30-dic-2026): en la esquina inferior derecha del título «Ofertas», `TitleRail` dibuja el total de ofertas de la app con el mismo rojo que «Nueva» (fondo `brand-red` al 16 % y letras `brand-red`, sobre fondo sólido), borde de 2 px del color del fondo (`border-background`) y esquinas completas; entra con movimiento y desenfoque (`MOTION.offset`, `MOTION.blur`, `TRANSITION_IN`) al cargar y cada vez que el número cambia; con «reducir movimiento», solo opacidad.


## Velo detrás de los paneles (Juan, 31-dic-2026) — NO TOCAR sin leer esto
Todo panel que se abre encima de la pantalla (`Drawer`, `Dialog`, `Sheet`, `AlertDialog`) pone detrás un **velo que oscurece Y desenfoca** lo de atrás. Se rompió más de una vez (29 y 31-dic) y se vuelve a romper si alguien reescribe esos archivos de shadcn sin darse cuenta.
- **Una sola definición:** `OVERLAY_BLUR` en `lib/layout.ts` (`bg-black/10` + `supports-backdrop-filter:backdrop-blur-sm`). Los cuatro velos (`DrawerOverlay`, `DialogOverlay`, `SheetOverlay`, `AlertDialogOverlay` en `components/ui/`) la usan como argumento de `cn(...)`. **No se escribe `backdrop-blur-*` ni `bg-black/*` a mano en ellos.** Si cambia el desenfoque, cambia solo la constante.
- **Todo `Drawer` es modal** (`modal` por defecto = `true`): `DrawerContent` solo monta el velo si `modal === true`. Nunca se pasa `modal={false}` ni `"trap-focus"` en un panel de la app: sin velo no hay desenfoque.
- **Si actualizas shadcn** (`pnpm dlx shadcn@latest add drawer|dialog|sheet|alert-dialog --overwrite`), el archivo vuelve a su versión original y se pierde `OVERLAY_BLUR` (y el `import` de `@/lib/layout`): hay que volver a ponerlo. La prueba `tests/overlay-blur.test.ts` falla si falta.
- **Un panel nuevo** se arma con el `Drawer` de shadcn y ya trae el velo; no se crea un velo propio.
- **Cómo se comprueba:** `tests/overlay-blur.test.ts` (los cuatro velos usan la constante, el `Drawer` monta el velo y nadie pasa `modal` distinto de verdadero). En WebKit se puede leer el estilo calculado (`backdrop-filter: blur(8px)` en `[data-slot="drawer-overlay"]`). Ojo: **las capturas de pantalla del WebKit sin pantalla (el de Playwright) NO dibujan `backdrop-filter`** (se comprobó con un elemento de control en una página en blanco), así que no sirven para decidir si «se ve» el desenfoque: eso se revisa a ojo en Safari.
