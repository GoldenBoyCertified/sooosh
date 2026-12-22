/** Direcciones de LinkedIn en su forma corta. Módulo puro (sin base de datos ni red): lo usan el servidor y el navegador. */
export const BATCH_MAX = 8

/** Solo vacantes de LinkedIn, en su forma corta (los correos las traen con rastreo y por `/comm/`). */
export function alertJobUrl(raw: string): string | null {
  const id = raw.match(/^https?:\/\/(?:[\w-]+\.)?linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[\w%-]*-)?(\d{6,})/i)?.[1]
  return id ? `https://www.linkedin.com/jobs/view/${id}/` : null
}

/** Publicaciones de LinkedIn (correos de la campana 🔔 de reclutadores y empresas): su forma canónica por el número de actividad. */
export function alertPostUrl(raw: string): string | null {
  const id = raw.match(/^https?:\/\/(?:[\w-]+\.)?linkedin\.com\/(?:comm\/)?(?:feed\/update\/urn:li:(?:activity|share|ugcPost):|posts\/[^\s?#]*?(?:activity|share|ugcPost)-)(\d{18,19})/i)?.[1]
  return id ? `https://www.linkedin.com/feed/update/urn:li:activity:${id}/` : null
}
