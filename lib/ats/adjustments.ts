import type { AtsExtras } from "@/lib/ats/enrich"
import { ADJUSTMENT_IDS, buildAtsDoc, type AdjustmentId, type AtsBlock, type AtsDoc } from "@/lib/ats/model"
import type { CV } from "@/lib/schemas/cv"

/**
 * Ajustes de la versión ATS que la persona acepta o rechaza (Juan, 3-dic-2026). Cada uno cambia el CV subido de una forma concreta y verificable; solo se ofrecen los que CAMBIAN algo en ESTE CV
 * (se detecta armando el documento con y sin el ajuste). Los textos son cortos a propósito (`docs/CONTENT-DESIGN.md`); las fuentes están en `docs/INVESTIGACION-ATS-2.md`.
 */
export type AdjustmentView = { id: AdjustmentId; title: string; improves: string; source: string; before: string; after: string; count: number }

const CATALOG: Record<AdjustmentId, { title: string; improves: string; source: string }> = {
  extras: { title: "Recuperar lo que el análisis no leyó", improves: "Experiencia y habilidades: no se pierde nada.", source: "Lector de CV" },
  dates: { title: "Fechas en un solo formato", improves: "Datos: el ATS lee bien cada fecha.", source: "MIT, Greenhouse" },
  titles: { title: "Cargos sin abreviaturas", improves: "Experiencia: te encuentran por el cargo.", source: "Greenhouse" },
  order: { title: "Del más reciente al más antiguo", improves: "Experiencia: el orden que espera un ATS.", source: "MIT, USAJOBS" },
  summary: { title: "Resumen más corto", improves: "Resumen: se lee en pocos segundos.", source: "MIT" },
  dedupe: { title: "Quitar repetidos", improves: "Habilidades y certificaciones: sin duplicados.", source: "Guías ATS" },
  "ai-summary": { title: "Escribir un resumen", improves: "Resumen: tu CV no traía uno.", source: "MIT" },
}

const lines = (doc: AtsDoc): string[] => [
  doc.headline,
  doc.contact,
  ...doc.sections.flatMap((s) => [s.title, ...s.blocks.flatMap((b: AtsBlock) => (b.kind === "para" ? [b.text] : [...(b.dateLine ? [b.dateLine] : []), b.head, ...b.lines, ...b.bullets]))]),
]
const short = (s: string) => (s.length > 90 ? `${s.slice(0, 87)}…` : s)

export type AdjustmentInput = { cv: CV; extras?: AtsExtras; summary?: string; headings?: "bold" | "upper"; groupRoles?: boolean; datesAbove?: boolean; roleFormat?: "dash" | "pipes" | "stacked" }

/** Los ajustes que cambian algo en este CV, con un antes y un después reales. */
export function detectAdjustments(input: AdjustmentInput): AdjustmentView[] {
  const base = { extras: input.extras, summary: input.summary, headings: input.headings, groupRoles: input.groupRoles, datesAbove: input.datesAbove, roleFormat: input.roleFormat }
  const withAll = lines(buildAtsDoc(input.cv, base))
  return ADJUSTMENT_IDS.flatMap((id) => {
    const without = lines(buildAtsDoc(input.cv, { ...base, skip: new Set([id]) }))
    if (JSON.stringify(without) === JSON.stringify(withAll)) return []
    const was = new Set(without)
    const now = new Set(withAll)
    const added = withAll.filter((l) => !was.has(l))
    const removed = without.filter((l) => !now.has(l))
    // Solo cambió el orden: se muestra el primer puesto de antes y de después.
    const reordered = !added.length && !removed.length
    const before = reordered ? without.find((l, i) => l !== withAll[i]) ?? "" : removed[0] ?? ""
    const after = reordered ? withAll.find((l, i) => l !== without[i]) ?? "" : added[0] ?? ""
    return [{ id, ...CATALOG[id], before: short(before), after: short(after), count: reordered ? 1 : Math.max(added.length, removed.length) }]
  })
}
