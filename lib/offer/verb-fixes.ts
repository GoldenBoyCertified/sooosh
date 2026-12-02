import { actionVerb } from "@/lib/analysis/cv-profile"
import { detectLang } from "@/lib/ats/lang"
import type { CV } from "@/lib/schemas/cv"

/**
 * Logros que NO empiezan con un verbo de acción (1-dic-2026). Los lectores (y la rúbrica de encaje) esperan «Realicé…», «Diseñé…», no «Discovery y definición del problema…». Se propone anteponer UN verbo neutro
 * («Realicé» / «Performed») al logro tal cual, sin cambiar nada más: no afirma nada nuevo salvo que la persona lo hizo, lo que ya implica estar en su lista de logros. Solo entra si la persona lo acepta.
 */
export type VerbFix = { from: string; to: string; where: string }

const START_TASK = /^(responsable|encargad|a cargo|funciones|tareas|apoyo|responsible|in charge|duties|tasked|worked on|helped|ayud|participe|participé|colabor)/i

export function verbFixes(cv: CV, opts: { limit?: number; skip?: ReadonlySet<string> } = {}): VerbFix[] {
  const verb = detectLang(cv).lang === "en" ? "Performed" : "Realicé"
  const out: VerbFix[] = []
  for (const e of cv.experience.slice(0, 3)) {
    for (const b of e.bullets) {
      const t = b.trim()
      if (!t || opts.skip?.has(b) || actionVerb(t) || START_TASK.test(t) || /^[^\p{L}]/u.test(t)) continue
      out.push({ from: b, to: `${verb} ${t.charAt(0).toLowerCase()}${t.slice(1)}`, where: `${e.role} · ${e.company}` })
    }
  }
  return out.slice(0, opts.limit ?? 12)
}
