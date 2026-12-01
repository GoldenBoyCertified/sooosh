import { computeFit } from "@/lib/analysis/fit"
import { hasEnoughForFit } from "@/lib/jobs/enough"
import type { CV } from "@/lib/schemas/cv"
import type { Offer } from "@/lib/schemas/offer"

/** Lo que muestra «Encaje con tu CV» en el detalle de una oferta: puntaje y qué cubre o no el CV. Reglas del motor de coincidencia, sin IA. `score: null` si la oferta no trae lo suficiente. */
export type FitSummary = { score: number | null; covered?: string[]; related?: string[]; missing?: string[] }

export function fitSummary(cv: CV, offer: Offer): FitSummary {
  if (!hasEnoughForFit(offer)) return { score: null }
  const fit = computeFit(cv, offer)
  return {
    score: Math.round(fit.overall),
    covered: fit.coverage.filter((c) => c.status === "cubierto").map((c) => c.term.label),
    related: fit.coverage.filter((c) => c.status === "relacionado").map((c) => c.term.label),
    missing: [...fit.gaps].sort((a, b) => Number(!!b.canonical) - Number(!!a.canonical)).slice(0, 8).map((g) => g.label),
  }
}
