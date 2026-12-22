/**
 * Fecha exacta de una publicación de LinkedIn A PARTIR DE SU ENLACE (22-dic-2026): el número largo de la dirección (`…activity-7540784626227728387…`, `…share-7540…`,
 * `urn:li:activity:7540…`) es un identificador con la hora de creación en sus bits altos (milisegundos desde 1970, desplazados 22 bits: se divide entre 2^22). No lee la página, no usa
 * sesión: sirve aun cuando LinkedIn pida iniciar sesión. Comprobado con 5 publicaciones guardadas (fechas coherentes con el día en que se guardaron).
 * Si el número no da una fecha razonable, devuelve null (nunca se inventa).
 */
const ID = /(?:activity|share|ugcPost)[-:](\d{18,19})/i
const MIN = Date.UTC(2015, 0, 1)

export function linkedinPostDate(url: string | null | undefined, now = new Date()): Date | null {
  const m = url && /linkedin\.com/i.test(url) ? ID.exec(decodeURIComponent(safe(url))) : null
  if (!m) return null
  const ms = Number(BigInt(m[1]) / BigInt(4194304))
  return ms >= MIN && ms <= now.getTime() + 86_400_000 ? new Date(ms) : null
}

function safe(u: string): string {
  try {
    decodeURIComponent(u)
    return u
  } catch {
    return ""
  }
}
