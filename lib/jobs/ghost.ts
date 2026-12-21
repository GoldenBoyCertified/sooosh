/**
 * Detector de ofertas fantasma: vacantes que parecen abiertas pero probablemente no llevan a una contratación. Solo usa señales que podemos MEDIR en los datos de Sooosh
 * (no adivina intenciones): cuánto lleva publicada, cuántas veces la misma empresa publicó y cerró el mismo cargo en el mismo país, y si la empresa se oculta.
 * Calibrado el 21-dic-2026 con las 5.851 activas: 1.099 llevan más de 30 días (ninguna pasa de 60), 13 son copias de un cargo cerrado 2+ veces (p. ej. 28 de 28 cerradas)
 * y 97 tienen al menos una copia cerrada. Los umbrales de abajo salen de esa distribución.
 */
export type GhostLevel = "none" | "posible" | "probable"
export type GhostAssessment = { level: GhostLevel; reasons: string[] }
export type GhostInput = { ageDays: number | null; closedCopies: number; company: string | null }

/** Empresas que ocultan su nombre («Importante empresa», «Confidencial»…): sin nombre no hay a quién preguntar. */
const ANONYMOUS = /^(importante|reconocida|prestigios[ao]|gran|multinacional|empresa)\b.*\b(empresa|compañía|compania|multinacional|cliente)\b|^confidencial\b|^empresa (confidencial|reservada|del sector)|^anónim|^anonim/i

export const AGE_WARN_DAYS = 30
export const AGE_STRONG_DAYS = 45

export function isAnonymousCompany(company: string | null): boolean {
  return !!company && ANONYMOUS.test(company.trim())
}

export function assessGhost(i: GhostInput): GhostAssessment {
  const reasons: string[] = []
  let points = 0
  if (i.closedCopies >= 2) {
    points += 2
    reasons.push(`La misma empresa ya publicó y cerró este cargo ${i.closedCopies} veces.`)
  } else if (i.closedCopies === 1) {
    points += 1
    reasons.push("La misma empresa ya publicó y cerró este cargo antes.")
  }
  if (i.ageDays !== null && i.ageDays > AGE_STRONG_DAYS) {
    points += 2
    reasons.push(`Lleva ${i.ageDays} días publicada.`)
  } else if (i.ageDays !== null && i.ageDays > AGE_WARN_DAYS) {
    points += 1
    reasons.push(`Lleva ${i.ageDays} días publicada.`)
  }
  if (isAnonymousCompany(i.company)) {
    points += 1
    reasons.push("La empresa no dice su nombre.")
  }
  // Una sola señal débil no basta para acusar a una oferta: hacen falta dos.
  const level: GhostLevel = points >= 3 ? "probable" : points === 2 ? "posible" : "none"
  return { level, reasons: level === "none" ? [] : reasons }
}
