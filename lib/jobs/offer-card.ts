import type { Apply } from "@/lib/jobs/apply"
import { extractDescription } from "@/lib/offer/description"
import { buildDraft, type WorkMode } from "@/lib/jobs/draft"
import type { Salary } from "@/lib/jobs/salary"
import type { Offer } from "@/lib/schemas/offer"

/**
 * Los datos de una oferta que no están en su estructura (`Offer`) pero que el buscador muestra en el detalle: ubicación, modalidad, contrato, nivel, sueldo y habilidades.
 * Salen de las MISMAS reglas deterministas del ingresador manual y del buscador (`buildDraft`, sin IA), así una oferta que la persona trae de otro sitio se ve igual que
 * una del buscador (1-dic-2026).
 */
export type OfferCard = {
  locationText?: string
  workMode?: WorkMode
  remoteScope?: string
  employmentType?: string
  seniority?: string
  salary?: Salary
  skills: string[]
  /** países/regiones donde se puede postular y país de la oferta (para el aviso «Antes de postular») */
  regions?: string[]
  country?: string | null
  /** cómo se postula (por el enlace de la oferta o por el texto): «Se aplica en Indeed», por correo… */
  apply?: Apply
  /** la descripción de la oferta (párrafos literales del texto): siempre se muestra en la columna izquierda */
  description?: string[]
}

export function offerCardFor(offer: Offer, text: string, url?: string): OfferCard {
  // Una oferta guardada con datos incompletos (versiones viejas, importaciones raras) no debe tumbar la lista entera: se muestra solo con lo que tenga.
  try {
    const d = buildDraft({ offer, text, url, fallbackHash: "wizard" })
    return { locationText: d.locationText, workMode: d.workMode, remoteScope: d.remoteScope, employmentType: d.employmentType, seniority: d.seniority, salary: d.salary, skills: d.skills, regions: d.regions, country: d.country ?? null, apply: d.apply, description: extractDescription(text, offer) }
  } catch {
    return { skills: [] }
  }
}
