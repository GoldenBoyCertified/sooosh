import { z } from "zod"

/**
 * Diseño de los CV que genera la app (1-dic-2026): lo que la persona elige UNA vez en «Ajustes» y se aplica al PDF y al Word de todas las pantallas. Cada opción sale de la investigación (Butterick: 10–12 pt y
 * interlineado de 120–145 %; guías ATS: márgenes de 1,27–2,54 cm, una sola fuente estándar, títulos en negrita o mayúsculas, viñetas simples) y se queda DENTRO de lo que el verificador de reglas ATS acepta
 * (`lib/ats/rules.ts`): una prueba recorre las combinaciones extremas y comprueba que sigan sobre 90 % de formato ATS. Los valores por defecto son los de siempre.
 * Fuentes: solo las que el PDF puede incrustar tal cual (vienen con macOS y se incrustan en el archivo, así que se ven igual en cualquier lector); Calibri no se ofrece porque no viene en macOS ni en Linux. En el Word, si el equipo de quien lo abre no tiene la fuente, Word usa una parecida: el PDF es el que garantiza el aspecto.
 */
export const DESIGN_OPTIONS = {
  font: ["Times New Roman", "Georgia", "Palatino", "Baskerville", "Charter", "PP Altera Text", "PP Altera Serif", "PP Altera Carve", "PP Altera Wedge", "PP Altera Sharpe", "PP Altera Ancient", "PP Altera Elegant", "PP Altera Sans", "PP Altera Sleek", "PP Fragment Serif", "PP Fragment Sans", "PP Fragment Glare", "PP Museum", "PP Neue Montreal", "PP Neue Corp Normal"],
  bodyPt: [9, 9.5, 10, 10.5, 11, 12],
  /** tamaño de los títulos (el nombre y los títulos de sección) respecto al texto */
  titleSize: ["small", "normal", "large"],
  /** alineación del encabezado (nombre, titular y contacto) Y de los títulos de sección; todo lo demás (párrafos, puestos, viñetas) siempre va a la izquierda */
  headerAlign: ["left", "center"],
  /** grosor de los títulos (nombre, títulos de sección y encabezados de puesto): negrita o seminegrita (solo cambia en las fuentes que traen ese peso; el Word siempre usa negrita) */
  titleWeight: ["bold", "semibold"],
  lineHeight: [1.2, 1.35, 1.45],
  marginMm: [13, 15, 17.5, 20, 22.5, 25],
  sectionGap: ["compact", "normal", "airy"],
  headings: ["bold", "upper"],
  bullet: ["•", "–"],
  /** sangría de las viñetas: con sangría (la viñeta un poco adentro del margen) o al borde (la viñeta pegada al margen) */
  bulletIndent: ["indent", "flush"],
  /** cargos consecutivos de una misma empresa: separados (cada uno con su empresa) o agrupados (la empresa una vez y los cargos sangrados debajo) */
  groupRoles: ["off", "on"],
  /** línea vertical a la izquierda de los cargos agrupados (solo si «agrupados» está activo) */
  roleLine: ["off", "on"],
  /** estilo del punto que marca el inicio de cada cargo sobre la línea: relleno, anillo, anillo con centro o rombo */
  roleDot: ["filled", "ring", "target", "diamond"],
  paper: ["A4", "Letter"],
  /** cuántas hojas: las que haga falta, una sola o hasta dos (se compacta el diseño, siempre dentro de lo permitido) */
  pages: ["auto", "one", "two"],
  /** con «Una sola» o «Hasta dos» hojas: ajustar el diseño (espacios, interlineado, márgenes y tamaño) para que quepa (sí) o respetarlo tal cual y solo avisar (no) */
  compact: ["off", "on"],
  /** pie de página: ninguno o «Página X de Y» */
  footer: ["none", "pages"],
} as const

export const atsDesignSchema = z.object({
  font: z.enum(DESIGN_OPTIONS.font),
  bodyPt: z.union([z.literal(9), z.literal(9.5), z.literal(10), z.literal(10.5), z.literal(11), z.literal(12)]),
  titleSize: z.enum(DESIGN_OPTIONS.titleSize),
  headerAlign: z.enum(DESIGN_OPTIONS.headerAlign),
  titleWeight: z.enum(DESIGN_OPTIONS.titleWeight),
  lineHeight: z.union([z.literal(1.2), z.literal(1.35), z.literal(1.45)]),
  marginMm: z.union([z.literal(13), z.literal(15), z.literal(17.5), z.literal(20), z.literal(22.5), z.literal(25)]),
  sectionGap: z.enum(DESIGN_OPTIONS.sectionGap),
  headings: z.enum(DESIGN_OPTIONS.headings),
  bullet: z.enum(DESIGN_OPTIONS.bullet),
  bulletIndent: z.enum(DESIGN_OPTIONS.bulletIndent),
  groupRoles: z.enum(DESIGN_OPTIONS.groupRoles),
  roleLine: z.enum(DESIGN_OPTIONS.roleLine),
  roleDot: z.enum(DESIGN_OPTIONS.roleDot),
  paper: z.enum(DESIGN_OPTIONS.paper),
  pages: z.enum(DESIGN_OPTIONS.pages),
  compact: z.enum(DESIGN_OPTIONS.compact),
  /** no partir un puesto (cargo, lugar y logros) entre dos hojas */
  keepTogether: z.boolean(),
  footer: z.enum(DESIGN_OPTIONS.footer),
})
export type AtsDesign = z.infer<typeof atsDesignSchema>

/** El diseño por defecto: Times New Roman 11 pt, interlineado 1,35, márgenes de 20 mm, títulos en negrita, viñeta «•», A4 (solo fuentes con serifas desde el 1-dic-2026; antes Arial 10,5 pt). */
export const DEFAULT_DESIGN: AtsDesign = { font: "Times New Roman", bodyPt: 11, lineHeight: 1.35, marginMm: 20, sectionGap: "normal", headings: "bold", bullet: "•", paper: "A4", pages: "auto", keepTogether: false, footer: "none", titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleLine: "off", roleDot: "filled", compact: "off" }

/** Lee un diseño venido de fuera (navegador, petición): lo que no sea válido vuelve al valor por defecto, campo por campo. */
export function parseDesign(raw: unknown): AtsDesign {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const out = { ...DEFAULT_DESIGN } as Record<string, unknown>
  for (const key of Object.keys(DEFAULT_DESIGN) as (keyof AtsDesign)[]) {
    const one = atsDesignSchema.shape[key].safeParse(o[key])
    if (one.success) out[key] = one.data
  }
  return out as AtsDesign
}

/**
 * Países donde Carta (Letter) es el tamaño de papel principal según los datos CLDR (Unicode, v45) que cita la página «Letter (paper size)» de Wikipedia; el resto, A4. Es una referencia, no una norma: en Colombia
 * una guía de CV dice que A4 es lo común, y por eso «Automático según tu país» es una opción y A4 sigue siendo el valor por defecto.
 */
export const LETTER_COUNTRIES: ReadonlySet<string> = new Set(["BZ", "CA", "CL", "CO", "CR", "SV", "GT", "MX", "NI", "PA", "PH", "PR", "US", "VE"])
export const paperForCountry = (country?: string | null): AtsDesign["paper"] => (country && LETTER_COUNTRIES.has(country.toUpperCase()) ? "Letter" : "A4")

/** Derivados del diseño que usan el PDF y el Word (un solo sitio para que no se desalineen). */
export function designMetrics(d: AtsDesign) {
  const title = { small: { name: 3.5, heading: 1 }, normal: { name: 5.5, heading: 1.5 }, large: { name: 7.5, heading: 2.5 } }[d.titleSize]
  const gap = { compact: { pt: 10, twips: 200 }, normal: { pt: 14, twips: 280 }, airy: { pt: 20, twips: 400 } }[d.sectionGap]
  return {
    bodyPt: d.bodyPt,
    // Normal: 16 pt el nombre y 12 pt los títulos con 10,5. Los títulos de sección siempre quedan ≥ 1 pt sobre el texto (así los lectores los reconocen como títulos).
    namePt: d.bodyPt + title.name,
    headingPt: d.bodyPt + title.heading,
    gapPt: gap.pt,
    gapTwips: gap.twips,
    lineWord: Math.round(200 * d.lineHeight), // 270 con 1,35: lo que ya usaba el Word
    marginTwips: Math.round((d.marginMm / 25.4) * 1440),
    page: d.paper === "Letter" ? { widthTwips: 12240, heightTwips: 15840 } : { widthTwips: 11906, heightTwips: 16838 },
  }
}

/**
 * Diseños cada vez más compactos para que el CV quepa en N hojas, SIN salirse de lo que aceptan las reglas ATS (10 pt, interlineado 1,2, márgenes de 1,5 cm). Cada paso parte del anterior y solo se incluye si cambia algo;
 * el primero es el diseño elegido tal cual. Nunca hace el diseño MÁS amplio que el elegido.
 */
export function compactionSteps(d: AtsDesign): AtsDesign[] {
  const steps: AtsDesign[] = [d]
  const push = (patch: Partial<AtsDesign>) => {
    const next = { ...steps[steps.length - 1], ...patch }
    if (JSON.stringify(next) !== JSON.stringify(steps[steps.length - 1])) steps.push(next)
  }
  push({ sectionGap: "compact" })
  push({ lineHeight: Math.min(d.lineHeight, 1.2) as AtsDesign["lineHeight"] })
  push({ marginMm: Math.min(d.marginMm, 15) as AtsDesign["marginMm"] })
  push({ bodyPt: Math.min(d.bodyPt, 10) as AtsDesign["bodyPt"] })
  return steps
}

/**
 * Diseños listos para elegir con un botón de opción (1-dic-2026). Cada uno fija la tipografía y el espaciado (y, el de «Una hoja», el número de hojas); el tamaño de hoja, el pie y «no partir puestos» los elige la persona
 * aparte y un diseño no los toca. «Clásico» es el de siempre y el que viene marcado. Todos se mantienen dentro de lo que aceptan las reglas ATS (una prueba los recorre con el verificador).
 */
export type DesignPreset = { id: string; name: string; description: string; design: Pick<AtsDesign, "font" | "bodyPt" | "lineHeight" | "marginMm" | "sectionGap" | "headings" | "bullet"> & Partial<Pick<AtsDesign, "pages">> }

export const DESIGN_PRESETS: DesignPreset[] = [
  { id: "clasico", name: "Clásico", description: "Times New Roman 11 pt, márgenes de 2 cm. Equilibrado y el más conocido.", design: { font: "Times New Roman", bodyPt: 11, lineHeight: 1.35, marginMm: 20, sectionGap: "normal", headings: "bold", bullet: "•" } },
  { id: "compacto", name: "Compacto", description: "Times New Roman 10 pt, interlineado ajustado y márgenes de 1,5 cm. Cabe más en cada hoja.", design: { font: "Times New Roman", bodyPt: 10, lineHeight: 1.2, marginMm: 15, sectionGap: "compact", headings: "bold", bullet: "•" } },
  { id: "una-hoja", name: "Una hoja", description: "El más compacto permitido y pide una sola hoja: ideal si tienes poca experiencia.", design: { font: "Times New Roman", bodyPt: 10, lineHeight: 1.2, marginMm: 15, sectionGap: "compact", headings: "bold", bullet: "•", pages: "one" } },
  { id: "comodo", name: "Cómodo", description: "Georgia 11 pt, más aire entre líneas y secciones. Se lee con facilidad.", design: { font: "Georgia", bodyPt: 11, lineHeight: 1.45, marginMm: 25, sectionGap: "airy", headings: "bold", bullet: "•" } },
  { id: "formal", name: "Formal", description: "Times New Roman 11 pt con títulos en mayúsculas y márgenes amplios. Sobrio y tradicional.", design: { font: "Times New Roman", bodyPt: 11, lineHeight: 1.35, marginMm: 25, sectionGap: "normal", headings: "upper", bullet: "•" } },
  { id: "moderno", name: "Moderno", description: "Georgia 10,5 pt con viñetas de guion. Cálido y legible.", design: { font: "Georgia", bodyPt: 10.5, lineHeight: 1.35, marginMm: 20, sectionGap: "normal", headings: "bold", bullet: "–" } },
  { id: "academico", name: "Académico", description: "Palatino 11 pt, de aire editorial. Para perfiles de investigación, docencia o escritura.", design: { font: "Palatino", bodyPt: 11, lineHeight: 1.35, marginMm: 25, sectionGap: "normal", headings: "bold", bullet: "•" } },
  { id: "elegante", name: "Elegante", description: "Baskerville 11 pt con títulos en mayúsculas. Refinado y sobrio.", design: { font: "Baskerville", bodyPt: 11, lineHeight: 1.35, marginMm: 25, sectionGap: "normal", headings: "upper", bullet: "•" } },
  { id: "editorial", name: "Editorial", description: "Charter 11 pt, robusta y muy legible impresa.", design: { font: "Charter", bodyPt: 11, lineHeight: 1.35, marginMm: 20, sectionGap: "normal", headings: "bold", bullet: "•" } },
  { id: "ejecutivo", name: "Ejecutivo", description: "Georgia 11 pt, títulos en mayúsculas y mucho espacio. Para perfiles senior.", design: { font: "Georgia", bodyPt: 11, lineHeight: 1.45, marginMm: 25, sectionGap: "airy", headings: "upper", bullet: "•" } },
]
export const DEFAULT_PRESET_ID = "clasico"

/** Aplica un diseño sobre el actual: cambia la tipografía y el espaciado; el tamaño de hoja, el pie y «no partir puestos» se quedan. El número de hojas solo cambia si el diseño lo fija; los demás lo devuelven a «las que haga falta». */
export const applyPreset = (current: AtsDesign, preset: DesignPreset): AtsDesign => ({ ...current, ...preset.design, pages: preset.design.pages ?? "auto" })

/** ¿Cuál de los diseños es el actual? `null` si la persona ajustó algo a mano («Personalizado»). */
export function matchPreset(d: AtsDesign): DesignPreset | null {
  return DESIGN_PRESETS.find((p) => (Object.keys(p.design) as (keyof DesignPreset["design"])[]).every((k) => d[k] === p.design[k]) && (p.design.pages ? true : d.pages === "auto")) ?? null
}

/** Cómo describir cada fuente en pantalla. Las del sistema tienen serifas (decisión de Juan, 1-dic-2026); el 2-dic-2026 sumó todas las de Pangram Pangram de `fonts/`, también las sans. */
export const FONT_META: Record<AtsDesign["font"], { note: string }> = {
  "Times New Roman": { note: "Clásica y compacta; la más usada en CV." },
  Georgia: { note: "Cómoda de leer; algo más ancha." },
  Palatino: { note: "Elegante y de aire editorial." },
  Baskerville: { note: "Refinada y de gran contraste." },
  Charter: { note: "Robusta y muy legible impresa." },
  "PP Altera Text": { note: "Pangram Pangram, serifa de texto. Solo en esta máquina." },
  "PP Altera Serif": { note: "Pangram Pangram, serifa humanista. Solo en esta máquina." },
  "PP Altera Carve": { note: "Pangram Pangram, serifa de trazo tallado; más de titulares. Solo en esta máquina." },
  "PP Altera Wedge": { note: "Pangram Pangram, serifa en cuña; más de titulares. Solo en esta máquina." },
  "PP Altera Sharpe": { note: "Pangram Pangram, serifa de contraste; más de titulares. Solo en esta máquina." },
  "PP Altera Ancient": { note: "Pangram Pangram, serifa antigua; más de titulares. Solo en esta máquina." },
  "PP Altera Elegant": { note: "Pangram Pangram, gótica elegante sin serifas. Solo en esta máquina." },
  "PP Altera Sans": { note: "Pangram Pangram, grotesca sin serifas. Solo en esta máquina." },
  "PP Altera Sleek": { note: "Pangram Pangram, humanista sin serifas. Solo en esta máquina." },
  "PP Fragment Serif": { note: "Pangram Pangram, serifa con cursivas. Solo en esta máquina." },
  "PP Fragment Sans": { note: "Pangram Pangram, sans grotesca. Solo en esta máquina." },
  "PP Fragment Glare": { note: "Pangram Pangram, serifa expresiva; más de titulares. Solo en esta máquina." },
  "PP Museum": { note: "Pangram Pangram, sans humanista de texto. Solo en esta máquina." },
  "PP Neue Montreal": { note: "Pangram Pangram, grotesca neutra. Solo en esta máquina." },
  "PP Neue Corp Normal": { note: "Pangram Pangram, geométrica corporativa. Solo en esta máquina." },
}
