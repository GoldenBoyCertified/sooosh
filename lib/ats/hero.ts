/**
 * Título grande de la pantalla «Optimizar para ATS» (Juan, 30-nov-2026): lleva la afinidad del archivo original con el formato ATS.
 * `ats`: `undefined` = se está midiendo; `null` = no se pudo medir (imagen, CV reabierto sin archivo, lectura fallida); objeto = medida.
 */
export function atsHeroTitle(ats: { percent: number } | null | undefined): string {
  if (ats === undefined) return "Midiendo afinidad ATS"
  if (ats === null) return "Tu CV y los ATS"
  return `Afinidad ATS: ${ats.percent} %`
}
