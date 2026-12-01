import { fold } from "@/lib/keywords/normalize"
import type { Offer } from "@/lib/schemas/offer"

const same = (a: string, b: string) => fold(a).replace(/\s+/g, " ").trim() === fold(b).replace(/\s+/g, " ").trim()

/**
 * Cargo y empresa de una oferta que llegó del favorito (1-dic-2026). La empresa de la PÁGINA (leída de su cabecera con las reglas del sitio) manda. Sin ella, la empresa que dedujo el análisis solo
 * se conserva si está escrita como línea propia del texto: una «empresa» sacada de partir el título por un guion («Product Designer – Plataformas de Gestión Documental») no lo está, y se descarta.
 * Si la empresa deducida era parte del título, el cargo vuelve a ser la línea completa del título.
 */
export function fixImportedIdentity(offer: Offer, text: string, page: { company?: string }): Offer {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean)
  const firstLine = lines[0] ?? ""
  const deduced = offer.company ?? undefined
  const deducedFromTitle = !!deduced && !lines.some((l) => same(l, deduced)) && fold(firstLine).includes(fold(deduced))
  const title = deducedFromTitle && firstLine.length > offer.title.length && fold(firstLine).startsWith(fold(offer.title)) ? firstLine : offer.title
  const company = page.company ?? (deducedFromTitle || (deduced && !lines.some((l) => same(l, deduced))) ? undefined : deduced)
  return { ...offer, title, company }
}
