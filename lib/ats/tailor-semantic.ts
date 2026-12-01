import { cosine, embed, resolveEmbedModel } from "@/lib/ai/embeddings"
import type { CV } from "@/lib/schemas/cv"
import type { Offer } from "@/lib/schemas/offer"
import { tailorCv, type TailorReport } from "./tailor"

/**
 * Orden por SIGNIFICADO (1-dic-2026, paso 3 del plan): el orden por palabras no ve que «sistema de diseño» y «design system» son lo mismo, ni que un logro sobre «pruebas con usuarios» respalda «investigación
 * cualitativa». Con los embeddings que ya usa la app (bge-m3, local) se mide cuánto se parece cada logro y cada habilidad a lo que la oferta pide, y ese puntaje se suma al de palabras. Solo REORDENA: no
 * cambia, agrega ni quita ningún texto. Sin Ollama o sin el modelo de embeddings, se usa solo el orden por palabras como hasta ahora.
 * Umbrales de bge-m3 de `lib/match/engine.ts` (`THRESHOLDS`): frase 0,5 y fragmento corto 0,66.
 */
const SENTENCE_FLOOR = 0.5
const SHORT_FLOOR = 0.66

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))

export async function semanticScores(cv: CV, offer: Offer, opts: { signal?: AbortSignal } = {}): Promise<Map<string, number> | null> {
  const model = await resolveEmbedModel()
  if (!model?.multilingual) return null
  const needs = [...offer.requirements, ...offer.responsibilities, ...offer.niceToHave, ...(offer.tools ?? [])].map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x.length >= 3).slice(0, 40)
  const bullets = [...new Set(cv.experience.flatMap((e) => e.bullets))].slice(0, 80)
  const skills = [...new Set(cv.skills.flatMap((g) => g.items))].slice(0, 80)
  if (needs.length === 0 || bullets.length + skills.length === 0) return null
  const vectors = await embed([...needs, ...bullets, ...skills], model.model, opts.signal)
  const need = vectors.slice(0, needs.length)
  const best = (v: number[]) => Math.max(...need.map((n) => cosine(v, n)))
  const out = new Map<string, number>()
  bullets.forEach((t, i) => out.set(t, clamp01((best(vectors[needs.length + i]) - SENTENCE_FLOOR) / 0.25)))
  skills.forEach((t, i) => out.set(t, clamp01((best(vectors[needs.length + bullets.length + i]) - SHORT_FLOOR) / 0.2)))
  return out
}

/** `tailorCv` con el puntaje por significado si hay embeddings; si algo falla, el orden por palabras de siempre. */
export async function tailorCvHybrid(cv: CV, offer: Offer, opts: { signal?: AbortSignal; alpha?: number } = {}): Promise<{ cv: CV; report: TailorReport; semantic: boolean }> {
  let semantic: Map<string, number> | null = null
  try {
    semantic = await semanticScores(cv, offer, { signal: opts.signal })
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e
  }
  const r = tailorCv(cv, offer, semantic ? { semantic, alpha: opts.alpha } : {})
  return { ...r, semantic: !!semantic }
}
