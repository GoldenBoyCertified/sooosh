# Tokens de diseño

Los tokens son **nombres con significado** que apuntan a clases estándar de Tailwind (nunca valores arbitrarios como `text-[13px]`). Viven en `lib/design-tokens.ts` y se usan con `token("nombre")`. Los colores, radios y fuentes siguen en `app/globals.css` (los de shadcn: `--primary`, `--background`, …). Una prueba (`tests/design-tokens.test.ts`) comprueba que cada token de código esté documentado aquí con las mismas clases.

## Tipografía de portada del buscador (20-nov-2026, pedido por Juan)

Ajuste: título y subtítulo más pequeños, más juntos y con menos espaciado entre letras.

| Token | Clases de Tailwind | Valores |
|---|---|---|
| `display-title` | `text-3xl font-semibold tracking-tight text-balance sm:text-4xl` | **TÍTULO GRANDE estándar** (aprobado por Juan el 30-nov-2026 tras probarlo en «Optimizar para ATS»): 30 px (móvil) / 36 px (≥ `sm`), peso **600**, interletraje −0,025 em. Sustituye al antiguo `hero-title` (24/30 px, peso 500, −0,05 em) |
| `hero-subtitle` | `text-sm tracking-tight text-balance text-muted-foreground` | 14 px, peso 400, interletraje −0,025 em (antes: 16 px y 0 em), color atenuado |
| `hero-stack` | `flex max-w-2xl flex-col items-center gap-1.5` | ancho máx. 42 rem, **6 px** entre título y subtítulo (antes: 12 px) |

Uso: `components/jobs/job-search.tsx` (portada) y, desde el 30-nov-2026 (pedido de Juan), el título de la pantalla «Optimizar para ATS» (`AtsHero`, `components/ats/ats-context.tsx`: «Tu CV tiene una afinidad ATS del N %» + descripción). El `hero-title` es la única excepción a la escala tipográfica general (`CLAUDE.md`) y solo se usa en esos dos sitios.

## Cómo añadir o cambiar un token
1. Cambia el valor en `lib/design-tokens.ts`.
2. Actualiza la fila de esta tabla (misma cadena de clases).
3. Corre `pnpm test`: la prueba falla si el código y este documento no coinciden.

## Regla de las hojas con carga (20-nov-2026, pedido por Juan)
En cualquier hoja (Dialog en escritorio o Drawer en móvil) que tarde en mostrar su contenido, **mientras carga solo aparece el cargador con sus frases (`LoadingState`), centrado en vertical y en horizontal respecto a la hoja; todo lo demás se oculta** (título, descripciones, botones). El título se conserva solo para lectores de pantalla (`sr-only`). Aplica hoy a **Fuentes** (mientras llega el estado) y a **Mi CV** (mientras se lee el archivo); toda hoja nueva con carga debe seguirla.

## Colores de efectos (20-nov-2026, pedidos por Juan)
Solo para `components/magic/*` (excepción documentada en `CLAUDE.md`); el resto de la app usa únicamente los colores del tema. Definidos en `lib/design-tokens.ts` (`EFFECT_COLORS`). Los colores se funden de dos en dos a lo largo del haz del distintivo «Ofertas encontradas»: en el tema **oscuro**, fríos (azul hielo en la cola, lila pálido en la cabeza); en el tema **claro**, cálidos (rosa en la cola, naranja en la cabeza).

| Token | Valor | Uso |
|---|---|---|
| `beam-ice` | `oklch(0.82 0.09 235)` | azul hielo: cola del haz |
| `beam-lilac` | `oklch(0.78 0.11 305)` | lila pálido: cabeza del haz |
| `beam-rose` | `oklch(0.76 0.15 8)` | rosa: cola del haz en el tema claro |
| `beam-orange` | `oklch(0.78 0.15 55)` | naranja: cabeza del haz en el tema claro |
| `flow-blue` | `oklch(0.7 0.07 245)` | azul frío: tono central del haz `FlowBeam` que recorre el borde de «Mi CV» y de la pantalla inicial al soltar o leer un CV (23-nov-2026) |
| `flow-ice` | `oklch(0.88 0.035 225)` | hielo: tono más claro del haz `FlowBeam` (paleta fría de azules y grises, pedida por Juan el 24-nov-2026; el 24-nov se bajó la saturación para que sea más sutil) |
| `flow-sky` | `oklch(0.78 0.06 238)` | cielo: azul medio del mismo haz |
| `flow-slate` | `oklch(0.62 0.03 255)` | pizarra: gris azulado oscuro del mismo haz |
| `flow-gray` | `oklch(0.8 0.02 250)` | gris azulado: el gris del mismo haz y el núcleo claro de su hilo |
| `curated-pink` | `oklch(0.72 0.17 5)` | rosa de la insignia «Curated by Sooosh»: fondo al 14 % de opacidad; texto e icono mezclados al 75 % con el color del texto del tema (rosa claro en oscuro, rosa profundo en claro) |
| `curated-size` | `0.625rem` | tamaño del texto y del icono de esa insignia (10 px; más pequeño que `text-xs`, el mínimo de la escala; pedido por Juan el 21-nov-2026) |
| `gold` / `gold-shine` | `oklch(0.8 0.1 85)` / `oklch(0.95 0.07 90)` | dorado del aviso «N nuevas desde tu última visita» y su brillo (`components/magic/gold-shine.tsx`, utilidad `shimmer` de shadcn; sin movimiento con «reducir movimiento»); pedido por Juan el 29-dic-2026 |
| `success` | `oklch(0.6 0.16 150)` | verde de «hecho» del panel de la extensión de formularios (botones de grupo ya completados, inactivos y sin opacidad; pedido por Juan el 8-dic-2026). Solo lo usa `extension/panel/*`, que lo recibe de `extension/scripts/tokens.mjs` |

## Anchos de página (30-nov-2026, pedido por Juan)
Tres anchos con nombre para las pantallas con barra superior de «volver», definidos en un solo sitio (`PAGE_WIDTH` en `components/common/page-shell.tsx`) y aplicados por `PageShell` a la barra y al contenido a la vez. Son clases estándar de Tailwind (sin CSS propio ni valores arbitrarios). El ancho es el del **contenido**; el relleno lateral (`px-4 sm:px-6`) va en un contenedor de afuera.

| Token | Clase | Ancho | Uso |
|---|---|---|---|
| `narrow` | `max-w-140` | 560 px | tareas cortas y enfocadas (optimizar para ATS). **Es el mínimo**: Juan vio 416 px «en extremo delgado» y pidió un valor mínimo siempre usado |
| `medium` | `max-w-2xl` | 672 px | listas: notificaciones, alertas, mis ofertas |
| `wide` | `max-w-4xl` | 896 px | dos columnas: ajustes |

Una pantalla nueva elige uno; no se inventan otros. Excepción tal cual (fuera de `PageShell`): el menú «¿Qué quieres hacer con tu CV?» (`cv-hub.tsx`) usa `max-w-104` (416 px), ajustado a mano con Juan el 30-nov-2026.
