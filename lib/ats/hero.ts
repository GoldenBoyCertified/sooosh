/** Lo que dice el título cuando ya hay una versión ATS generada (o guardada), antes del porcentaje (Juan, 30-nov-2026). */
export const READY_LABEL = "Tu versión ATS está lista:"

/**
 * Título grande de la pantalla «Optimizar para ATS» (Juan, 30-nov-2026): lleva la afinidad del archivo original con el formato ATS.
 * `ready`: ya hay una versión ATS generada: «Tu versión ATS está lista: 97 %» en vez de «Afinidad ATS: 97 %». `ats`: `undefined` = se está midiendo; `null` = no se pudo medir (imagen, CV reabierto sin archivo, lectura fallida); objeto = medida.
 */
export function atsHeroTitle(ats: { percent: number } | null | undefined, ready = false): string {
  if (ats === undefined) return "Midiendo afinidad ATS"
  if (ats === null) return "Tu CV y los ATS"
  return `${ready ? READY_LABEL : "Afinidad ATS:"} ${ats.percent} %`
}
