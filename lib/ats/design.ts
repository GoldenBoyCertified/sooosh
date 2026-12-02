import { z } from "zod"

/**
 * Diseño de los CV que genera la app (1-dic-2026): lo que la persona elige UNA vez en «Ajustes» y se aplica al PDF y al Word de todas las pantallas. Cada opción sale de la investigación (Butterick: 10–12 pt y
 * interlineado de 120–145 %; guías ATS: márgenes de 1,27–2,54 cm, una sola fuente estándar, títulos en negrita o mayúsculas, viñetas simples) y se queda DENTRO de lo que el verificador de reglas ATS acepta
 * (`lib/ats/rules.ts`): una prueba recorre las combinaciones extremas y comprueba que sigan sobre 90 % de formato ATS. Los valores por defecto son los de siempre.
 * Fuentes: Calibri no se ofrece porque no viene en macOS ni en Linux (el PDF la sustituiría por otra).
 */
export const DESIGN_OPTIONS = {
  font: ["Arial", "Times New Roman", "Georgia"],
  bodyPt: [10, 10.5, 11, 12],
  lineHeight: [1.2, 1.35, 1.45],
  marginMm: [15, 20, 25],
  sectionGap: ["compact", "normal", "airy"],
  headings: ["bold", "upper"],
  bullet: ["•", "–"],
  paper: ["A4", "Letter"],
} as const

export const atsDesignSchema = z.object({
  font: z.enum(DESIGN_OPTIONS.font),
  bodyPt: z.union([z.literal(10), z.literal(10.5), z.literal(11), z.literal(12)]),
  lineHeight: z.union([z.literal(1.2), z.literal(1.35), z.literal(1.45)]),
  marginMm: z.union([z.literal(15), z.literal(20), z.literal(25)]),
  sectionGap: z.enum(DESIGN_OPTIONS.sectionGap),
  headings: z.enum(DESIGN_OPTIONS.headings),
  bullet: z.enum(DESIGN_OPTIONS.bullet),
  paper: z.enum(DESIGN_OPTIONS.paper),
})
export type AtsDesign = z.infer<typeof atsDesignSchema>

/** El diseño de siempre: Arial 10,5 pt, interlineado 1,35, márgenes de 20 mm, títulos en negrita, viñeta «•», A4. */
export const DEFAULT_DESIGN: AtsDesign = { font: "Arial", bodyPt: 10.5, lineHeight: 1.35, marginMm: 20, sectionGap: "normal", headings: "bold", bullet: "•", paper: "A4" }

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

/** Derivados del diseño que usan el PDF y el Word (un solo sitio para que no se desalineen). */
export function designMetrics(d: AtsDesign) {
  const gap = { compact: { pt: 10, twips: 200 }, normal: { pt: 14, twips: 280 }, airy: { pt: 20, twips: 400 } }[d.sectionGap]
  return {
    bodyPt: d.bodyPt,
    namePt: d.bodyPt + 5.5, // 16 pt con 10,5
    headingPt: d.bodyPt + 1.5, // 12 pt con 10,5
    gapPt: gap.pt,
    gapTwips: gap.twips,
    lineWord: Math.round(200 * d.lineHeight), // 270 con 1,35: lo que ya usaba el Word
    marginTwips: Math.round((d.marginMm / 25.4) * 1440),
    page: d.paper === "Letter" ? { widthTwips: 12240, heightTwips: 15840 } : { widthTwips: 11906, heightTwips: 16838 },
  }
}
