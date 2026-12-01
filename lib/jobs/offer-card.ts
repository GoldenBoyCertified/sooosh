import type { Apply } from "@/lib/jobs/apply"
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
  /** cómo se postula (por el enlace de la oferta o por el texto): «Se aplica en Indeed», por correo… */
  apply?: Apply
}

export function offerCardFor(offer: Offer, text: string, url?: string): OfferCard {
  const d = buildDraft({ offer, text, url, fallbackHash: "wizard" })
  return { locationText: d.locationText, workMode: d.workMode, remoteScope: d.remoteScope, employmentType: d.employmentType, seniority: d.seniority, salary: d.salary, skills: d.skills, apply: d.apply }
}
