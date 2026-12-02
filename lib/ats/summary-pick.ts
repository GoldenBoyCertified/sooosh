import type { AIProvider } from "@/lib/ai"
import { computeFit } from "@/lib/analysis/fit"
import type { CV } from "@/lib/schemas/cv"
import type { Offer } from "@/lib/schemas/offer"
import { cvCorpus, verifyNoInvention } from "@/lib/rewrite/verify"
import { termsSummary } from "./summary-terms"
import { generateSummary, type SummaryResult } from "./summary"
import type { AtsLang } from "./headings"

/**
 * Resumen orientado a la oferta CON PRUEBA (1-dic-2026). Antes se escribía una sola versión y se ofrecía sin medirla: en un caso real bajó el encaje de 58 a 55 %. Ahora (idea tomada del ciclo
 * «generar → puntuar» de Resume-Matcher, con el puntaje por reglas y no por la IA): se piden VARIAS versiones, cada una pasa el verificador anti-invención, se mide el encaje de cada una con
 * `computeFit` y solo se ofrece la mejor SI mejora el encaje del CV tal como está. Si ninguna mejora, no se ofrece ninguna y se queda el resumen de la persona.
 */
export const MIN_GAIN = 1

export type SummaryTry = { mode: "terms" | "rewrite" | "facts"; text: string | null; score: number | null; reason?: SummaryResult["reason"] }
export type SummaryPick = { summary: string | null; /** encaje del CV con su resumen actual */ baseline: number; /** encaje con el resumen elegido */ score: number | null; tried: SummaryTry[]; reason: "no-mejora" | NonNullable<SummaryResult["reason"]> | null }

export async function pickBestSummary(cv: CV, offer: Offer, lang: AtsLang, opts: { provider?: AIProvider; signal?: AbortSignal; now?: Date } = {}): Promise<SummaryPick> {
  const base = computeFit(cv, offer)
  const baseline = base.overall
  // Los términos de la oferta que el CV YA cubre, los más importantes primero: son los únicos que el resumen puede poner adelante sin inventar.
  // Solo los que el verificador aceptaría tal cual: la etiqueta de la oferta («Diseño UX/UI») puede traer palabras o siglas que el CV no escribe así, y el modelo las copiaría y el resumen se rechazaría.
  const corpus = cvCorpus({ ...cv, sectionOrder: undefined })
  const priorityTerms = base.coverage.filter((c) => c.status !== "ausente" && verifyNoInvention(corpus, c.term.label).ok).map((c) => c.term.label).slice(0, 10)
  const modes: ("rewrite" | "facts")[] = cv.summary?.trim() ? ["rewrite", "facts"] : ["facts"]
  const tried: SummaryTry[] = []
  // Sin IA y al instante: el resumen de la persona + lo que la oferta pide y su CV ya cubre. Compite con las versiones de la IA por su encaje medido.
  const byTerms = termsSummary(cv, offer, { now: opts.now })
  if (byTerms) tried.push({ mode: "terms", text: byTerms, score: computeFit({ ...cv, summary: byTerms }, offer).overall })
  for (const mode of modes) {
    const s = await generateSummary(cv, lang, { focus: offer.title, mode, priorityTerms, provider: opts.provider, signal: opts.signal, now: opts.now })
    if (s.summary) tried.push({ mode, text: s.summary, score: computeFit({ ...cv, summary: s.summary }, offer).overall })
    else {
      tried.push({ mode, text: null, score: null, reason: s.reason })
      if (s.reason === "ia-no-disponible") break
    }
  }
  const scored = tried.filter((t): t is SummaryTry & { text: string; score: number } => t.text !== null && t.score !== null)
  const best = scored.sort((a, b) => b.score - a.score)[0]
  if (best && best.score >= baseline + MIN_GAIN) return { summary: best.text, baseline: Math.round(baseline), score: Math.round(best.score), tried, reason: null }
  return { summary: null, baseline: Math.round(baseline), score: best ? Math.round(best.score) : null, tried, reason: best ? "no-mejora" : (tried.at(-1)?.reason ?? "forma") }
}
