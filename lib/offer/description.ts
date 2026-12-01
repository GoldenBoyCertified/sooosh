import { sectionOf } from "@/lib/ai/parse-offer-lines"
import { fold } from "@/lib/keywords/normalize"
import type { Offer } from "@/lib/schemas/offer"

/** Título de la sección que describe el puesto («Descripción del cargo», «Descripción completa del empleo», «Job description», «Sobre el rol»…). */
const DESCRIPTION_HEADING = /^(descripcion( completa)?( del| de la| de)?( cargo| empleo| oferta| puesto| vacante| trabajo)?|descripcion del puesto de trabajo|job description|about the (role|job|position)|sobre (el|la) (cargo|rol|vacante|oferta|posicion)|acerca de (la|el) (oferta|cargo|vacante)|el rol|the role|resumen del cargo)$/

const clean = (l: string) => l.replace(/^[\s*#_\-–•·▪◦►●○■□>]+/, "").replace(/\s+/g, " ").trim()
const isDescriptionHeading = (l: string) => DESCRIPTION_HEADING.test(fold(clean(l)).replace(/[:：\s]+$/, ""))
/** Línea de datos sueltos (sueldo, tipo de contrato, lugar) que no es parte de la descripción. */
const isMeta = (l: string) => /\$|\bcop\b|\busd\b|por (mes|hora|año|ano)|\bde\s+[A-ZÁÉÍÓÚ][\wáéíóúñ]+,\s*[A-ZÁÉÍÓÚ]/.test(l) && l.length < 80

const MAX_CHARS = 1400

/**
 * La DESCRIPCIÓN de la oferta (1-dic-2026): todas las ofertas, por mal armadas que estén, cuentan en algún lado de qué trata el puesto. Se busca, en este orden y sin IA:
 * 1) lo que sigue a un título «Descripción…» hasta la siguiente sección (requisitos, funciones, deseables, beneficios…); 2) los párrafos entre el título de la oferta y la primera sección;
 * 3) los primeros párrafos largos que no son requisitos ni funciones; 4) el comienzo del texto. Siempre devuelve algo si el texto tiene contenido. Cada elemento es un párrafo literal de la oferta.
 */
export function extractDescription(text: string, offer?: Pick<Offer, "requirements" | "responsibilities" | "niceToHave">, opts: { /** la primera línea es el título de la oferta (texto pegado o del favorito); en el texto de una fuente automática no lo es */ hasTitle?: boolean } = {}): string[] {
  const skip = opts.hasTitle === false ? 0 : 1
  const lines = text.split("\n").map(clean).filter(Boolean)
  if (lines.length === 0) return []
  const cap = (xs: string[]) => {
    const out: string[] = []
    let n = 0
    for (const x of xs) {
      if (n + x.length > MAX_CHARS && out.length > 0) break
      out.push(x.length > MAX_CHARS ? x.slice(0, MAX_CHARS - 1) + "…" : x)
      n += x.length
    }
    return out
  }
  const listed = new Set([...(offer?.requirements ?? []), ...(offer?.responsibilities ?? []), ...(offer?.niceToHave ?? [])].map((x) => fold(clean(x))))
  const prose = (l: string, min: number) => l.length >= min && !isMeta(l) && !listed.has(fold(l))

  // 1) Tras un título «Descripción…»
  const fromHeading: string[] = []
  for (let i = 0; i < lines.length; i++) {
    if (!isDescriptionHeading(lines[i])) continue
    for (let j = i + 1; j < lines.length; j++) {
      if (isDescriptionHeading(lines[j])) continue
      if (sectionOf(lines[j])) break
      if (prose(lines[j], 25)) fromHeading.push(lines[j])
    }
  }
  if (fromHeading.length) return cap([...new Set(fromHeading)])

  // 2) Entre el título y la primera sección
  const firstSection = lines.findIndex((l, i) => i >= skip && sectionOf(l) && sectionOf(l) !== "other")
  const head = lines.slice(skip, firstSection === -1 ? lines.length : firstSection).filter((l) => prose(l, 50))
  if (head.length) return cap(head)

  // 3) Primeros párrafos largos que no son listas
  const long = lines.slice(skip).filter((l) => prose(l, 60) && !sectionOf(l))
  if (long.length) return cap(long.slice(0, 3))

  // 4) El comienzo del texto
  return cap([lines.slice(skip).join(" ").slice(0, 400) || lines[0]])
}

/** La oferta guardada en la base lleva su descripción dentro del mismo JSON (`offer.description`, sin columna aparte). Al reescribir la oferta (enriquecimiento) se conserva. */
export type OfferWithDescription = Offer & { description?: string[] }
export const descriptionOf = (offer: unknown): string[] => {
  const d = (offer as { description?: unknown } | null)?.description
  return Array.isArray(d) ? d.filter((x): x is string => typeof x === "string") : []
}
export const keepDescription = <T extends object>(prev: unknown, next: T): T & { description?: string[] } => {
  const d = descriptionOf(prev)
  return d.length ? { ...next, description: d } : next
}
