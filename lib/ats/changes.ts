import type { AtsDoc, AtsBlock } from "@/lib/ats/model"
import type { CV } from "@/lib/schemas/cv"

const flat = (b: AtsBlock) => (b.kind === "para" ? [b.text] : [b.head, ...b.lines, ...b.bullets])

/**
 * Qué cambió del CV original (el que validó la persona) al optimizado, dicho en frases cortas y con cifras (content design: `docs/CONTENT-DESIGN.md`). `plain` = el mismo CV sin lo que
 * agregó la optimización (resumen de la IA y lectura profunda). Todo sale de comparar de verdad; si nada cambió, la lista queda vacía.
 */
export function describeChanges(original: CV, doc: AtsDoc, plain: AtsDoc): string[] {
  const out: string[] = []
  if (doc.summarySource === "ia") out.push("Resumen profesional: tu CV no traía uno y lo escribimos con IA local.")
  if (doc.warnings.some((w) => w.code === "summary-cut")) out.push("Resumen: se dejaron sus primeras frases (lo ideal son 2–4 líneas).")

  for (const s of doc.sections) {
    if (s.key === "summary") continue
    const before = new Set((plain.sections.find((p) => p.key === s.key)?.blocks ?? []).flatMap(flat))
    const added = s.blocks.flatMap(flat).filter((l) => !before.has(l)).length
    if (added) out.push(`${s.title}: recuperamos ${added} ${added === 1 ? "línea" : "líneas"} de tu CV original.`)
  }

  const heads = doc.sections.find((s) => s.key === "experience")?.blocks.flatMap((b) => (b.kind === "entry" ? [b.head] : [])) ?? []
  const redated = original.experience.filter((e) => e.startDate && !heads.some((h) => h.includes(e.startDate))).length
  if (redated) out.push(`Fechas: ${redated} ${redated === 1 ? "cargo" : "cargos"} con el formato MM/AAAA.`)

  const abbrev = doc.warnings.filter((w) => w.code === "title-abbrev").length
  if (abbrev) out.push(`Cargos: ${abbrev} ${abbrev === 1 ? "abreviatura escrita" : "abreviaturas escritas"} completa.`)

  const have = doc.sections.map((s) => s.key)
  const wanted = original.sectionOrder?.filter((k) => have.includes(k))
  if (wanted && wanted.join() !== have.join()) out.push("Secciones: ordenadas como las espera un ATS.")
  return out
}
