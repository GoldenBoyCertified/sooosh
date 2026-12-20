import { skillsIn } from "@/lib/analysis/offer-profile"
import { detectLanguage } from "@/lib/cv/diagnosis"
import { offerSchema, type Offer } from "@/lib/schemas/offer"
import { splitSections, yearsFrom } from "@/lib/sources/sections"
import type { FetchedOffer } from "./fetch-url"

/**
 * La oferta de una página ya leída, armada con reglas (sin IA: en producción no hay modelo). `null` si no se reconoce una oferta (sin título o sin
 * contenido). Solo usa lo que dice la página. A diferencia de las fuentes automáticas, no filtra por país ni idioma: la persona eligió esta oferta.
 */
export function offerFromPage(page: FetchedOffer): { offer: Offer; text: string } | null {
  const title = (page.title ?? "").trim()
  const text = page.text.trim()
  if (!title || text.length < 200) return null
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean)
  const sections = splitSections(lines)
  const lang = detectLanguage(text).lang
  const tools = [...new Set(skillsIn(text).filter((s) => s.category === "tool" || s.category === "tech").map((s) => s.label))]
  const offer = offerSchema.parse({
    title: title.slice(0, 200),
    company: page.company?.slice(0, 200) || undefined,
    language: lang === "es" || lang === "en" ? lang : "otro",
    yearsExperience: yearsFrom(sections.requirements ?? []),
    requirements: sections.requirements ?? [],
    niceToHave: sections.niceToHave ?? [],
    responsibilities: sections.responsibilities ?? [],
    tools: tools.slice(0, 12),
  })
  return { offer, text }
}
