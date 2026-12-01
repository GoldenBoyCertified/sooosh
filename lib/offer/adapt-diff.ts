import type { CV } from "@/lib/schemas/cv"

/**
 * Qué cambió entre tu CV y el adaptado a la oferta (1-dic-2026), calculado solo comparando los dos: el adaptado únicamente REORDENA (habilidades y logros) y, si la persona lo aceptó, trae otro resumen.
 * Nada se agrega ni se quita; aquí se dice qué subió para que la persona lo vea.
 */
export type AdaptDiff = {
  /** habilidades que ahora van entre las primeras y antes no */
  skillsUp: string[]
  /** logros que subieron dentro de su experiencia (el primero de cada una) */
  bulletsUp: { role: string; company: string; text: string }[]
  summary: { before: string; after: string; changed: boolean }
}

const TOP_SKILLS = 10
const flat = (cv: CV) => cv.skills.flatMap((g) => g.items)

export function diffAdapted(before: CV, after: CV): AdaptDiff {
  const was = new Set(flat(before).slice(0, TOP_SKILLS).map((x) => x.toLowerCase()))
  const skillsUp = flat(after).slice(0, TOP_SKILLS).filter((x) => !was.has(x.toLowerCase()))
  const bulletsUp: AdaptDiff["bulletsUp"] = []
  for (const e of after.experience) {
    const prev = before.experience.find((p) => p.company === e.company && p.role === e.role && p.startDate === e.startDate)
    if (!prev || e.bullets.length < 2) continue
    const top = e.bullets[0]
    if (prev.bullets[0] !== top) bulletsUp.push({ role: e.role, company: e.company, text: top })
  }
  const b = before.summary?.trim() ?? ""
  const a = after.summary?.trim() ?? ""
  return { skillsUp, bulletsUp: bulletsUp.slice(0, 4), summary: { before: b, after: a, changed: a !== b } }
}

/** Grupo de habilidades donde entra lo que la persona confirma que SÍ ha hecho; es suyo, no de la IA: nada se agrega sin que lo marque. */
export const CONFIRMED_CATEGORY = "Prácticas y herramientas"
