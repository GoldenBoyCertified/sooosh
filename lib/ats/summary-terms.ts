import { computeFit } from "@/lib/analysis/fit"
import { fullHeadline } from "@/lib/cv/headline"
import { fold } from "@/lib/keywords/normalize"
import { cvCorpus, verifyNoInvention } from "@/lib/rewrite/verify"
import { summaryFacts, MAX_CHARS } from "./summary"
import type { CV } from "@/lib/schemas/cv"
import type { Offer } from "@/lib/schemas/offer"

/**
 * Resumen «con lo que la oferta pide y tu CV ya tiene» (1-dic-2026), SIN IA. En el diagnóstico del encaje, lo que más puntos hacía perder era que el resumen no nombrara las habilidades principales de la oferta
 * que el CV SÍ respalda (+5,8 de encaje con solo sumarlas, sobre 150 pruebas). Se parte de las dos primeras frases del resumen de la persona (o, si no tiene, de su titular) y se suma «Experiencia en …» con los
 * términos de mayor peso de la oferta que su CV ya cubre y el resumen aún no nombra. Todo sale del CV: cada término pasa el verificador anti-invención y el resultado respeta lo que piden las reglas ATS
 * (2–4 frases y unos 400 caracteres, ATS-S3). Si no hay nada que sumar, devuelve null.
 */
const MAX_TERMS = 5
const sentencesOf = (s: string) => (s.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? []).map((x) => x.trim()).filter(Boolean)

export function termsSummary(cv: CV, offer: Offer, opts: { now?: Date } = {}): string | null {
  const fit = computeFit(cv, offer)
  const corpus = cvCorpus({ ...cv, sectionOrder: undefined })
  const guard = `${corpus}\n${summaryFacts(cv, opts.now).yearsOfExperience ?? ""}`
  // De dónde se parte: las 2 primeras frases del resumen, o el titular (nunca más de lo que cabe).
  const own = sentencesOf((cv.summary ?? "").trim())
  let head = own.slice(0, 2).join(" ")
  if (!head) {
    const h = fullHeadline(cv.header).trim()
    head = h ? `${h.replace(/[.!?]+$/, "")}.` : ""
  }
  if (!head) return null
  const mentioned = fold(head)
  const terms = fit.coverage
    .filter((c) => c.term.necessity !== "contexto" && c.term.canonical && c.status === "cubierto" && !c.term.aliases.some((a) => mentioned.includes(fold(a))) && verifyNoInvention(guard, c.term.label).ok)
    .map((c) => c.term.label)
  const unique = [...new Set(terms)]
  for (let n = Math.min(MAX_TERMS, unique.length); n >= 1; n--) {
    const text = `${head}${/[.!?]$/.test(head) ? "" : "."} Experiencia en ${unique.slice(0, n).join(", ")}.`.replace(/\s+/g, " ").trim()
    const sentences = sentencesOf(text).length
    if (sentences >= 2 && sentences <= 4 && text.length <= MAX_CHARS && !/!/.test(text) && verifyNoInvention(guard, text).ok) return text
  }
  return null
}
