import type { CV } from "@/lib/schemas/cv"

/**
 * La línea de resumen de cada fila plegada de «Your resume» (Juan, 30-dic-2026): dice qué hay dentro sin abrirla. `empty: true` = falta llenarla
 * (la fila lo marca). Función pura sobre el perfil: sin React, fácil de probar.
 */
export type SectionSummary = { text: string; empty: boolean }

const has = (s?: string | null) => !!s?.trim() && s.trim() !== "Sin nombre"
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const empty = (text = "Sin completar"): SectionSummary => ({ text, empty: true })
const done = (text: string): SectionSummary => ({ text, empty: false })

export function summarizeSection(id: string, cv: Partial<CV>): SectionSummary {
  const h = cv.header
  switch (id) {
    case "datos":
      return has(h?.fullName) ? done([h?.fullName, h?.headline].filter(has).join(" · ")) : empty("Falta tu nombre")
    case "titulares": {
      const n = (h?.taglines ?? []).length
      const groups = h?.taglineGroups?.length ?? 0
      return n ? done(groups > 1 ? `${plural(groups, "grupo", "grupos")} · en uso ${n}` : plural(n, "titular", "titulares")) : empty("Opcional")
    }
    case "contacto": {
      const parts = [has(h?.email) && "correo", has(h?.phone) && "teléfono", has(h?.location) && "ubicación"].filter(Boolean)
      return parts.length ? done(parts.join(" · ")) : empty("Sin datos de contacto")
    }
    case "resumen":
      return has(cv.summary) ? done(`${cv.summary!.trim().split(/\s+/).length} palabras`) : empty("Falta tu resumen")
    case "disponibilidad": {
      const a = cv.availability
      const set = !!a && (!!a.start || (a.modality?.length ?? 0) > 0 || (a.schedule?.length ?? 0) > 0 || (a.contract?.length ?? 0) > 0 || has(a.workAuth))
      return set ? done(a!.hidden ? "Oculta en el CV" : "Definida") : empty("Opcional")
    }
    case "experiencia": {
      const exp = cv.experience ?? []
      const companies = new Set(exp.map((e) => e.groupId || e.company))
      return exp.length ? done(`${plural(exp.length, "cargo", "cargos")} · ${plural(companies.size, "empresa", "empresas")}`) : empty("Aún no agregas empresas")
    }
    case "educacion": {
      const n = (cv.education ?? []).length
      return n ? done(plural(n, "estudio", "estudios")) : empty("Aún no agregas estudios")
    }
    case "habilidades": {
      const groups = cv.skills ?? []
      const items = groups.reduce((a, g) => a + (g.items?.length ?? 0), 0)
      return items ? done(`${plural(items, "habilidad", "habilidades")} · ${plural(groups.length, "grupo", "grupos")}`) : empty("Aún no agregas habilidades")
    }
    case "idiomas": {
      const n = (cv.languages ?? []).length
      return n ? done(plural(n, "idioma", "idiomas")) : empty("Aún no agregas idiomas")
    }
    case "proyectos": {
      const n = (cv.projects ?? []).length
      return n ? done(plural(n, "proyecto", "proyectos")) : empty("Opcional")
    }
    default: {
      const n = ((cv as Record<string, unknown>)[id] as unknown[] | undefined)?.length ?? 0
      return n ? done(plural(n, "elemento", "elementos")) : empty("Vacía")
    }
  }
}
