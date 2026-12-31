/**
 * Medidas de estructura que se repiten en varias pantallas (docs/DESIGN-SYSTEM.md §2 y §6). Se usan estas constantes y no números sueltos.
 */

/** Aire al final de una lista con el buscador flotante encima: alto del campo (44) + margen (12) + respiro (8) ≈ 64, redondeado a la escala (96 px). */
export const FLOATING_CLEARANCE = "pb-28"

/** Aire extra mientras el aviso de privacidad (consentimiento) ocupa el pie de la pantalla. */
export const CONSENT_CLEARANCE = "pb-72"

/**
 * Cristal para lo que FLOTA sobre contenido que se desplaza (hoy: el buscador y el botón de filtros; docs/DESIGN-SYSTEM.md §3): fondo del tema semitransparente + desenfoque + más saturación,
 * para que el texto se lea sin importar lo que pase por detrás. Solo `backdrop-filter` con `blur` y `saturate` (funciona en Safari y Chrome); el efecto de refracción con filtros SVG no
 * lo soporta Safari. Se repite `dark:` porque los campos de shadcn fijan su fondo con esa variante.
 */
/**
 * El velo de TODO panel que se abre encima de la pantalla (Drawer, Dialog, Sheet y AlertDialog): oscurece y DESENFOCA lo de atrás. Una sola definición (Juan, 31-dic-2026:
 * «cuando sale un drawer no se pone el blur por detrás, se daña constantemente»); `tests/overlay-blur.test.ts` falla si algún velo no la usa. Ver «Velo detrás de los paneles» en
 * `docs/DESIGN-SYSTEM.md` antes de tocar cualquiera de los cuatro.
 */
export const OVERLAY_BLUR = "bg-black/10 supports-backdrop-filter:backdrop-blur-sm"

export const GLASS = "bg-background/60 dark:bg-background/60 backdrop-blur-xl backdrop-saturate-150"

/** El margen lateral ÚNICO de toda pantalla móvil (Juan, 30-dic-2026): lo que va en el borde (títulos, listas, tarjetas, campos) arranca en el mismo x. Ver `docs/PRINCIPIOS-UX.md`. */
export const PAGE_GUTTER = "px-4"
