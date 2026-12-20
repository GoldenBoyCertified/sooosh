import { parseAtsUrl } from "./companies"

/** Dirección tal como conviene leerla: sin protocolo se asume https, y una búsqueda de LinkedIn con una oferta abierta es esa oferta. */
export function normalizeLink(raw: string): string {
  const address = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`
  try {
    const u = new URL(address)
    const job = u.searchParams.get("currentJobId")
    if (/(^|\.)linkedin\.com$/.test(u.hostname) && job && /^\d+$/.test(job)) return `https://www.linkedin.com/jobs/view/${job}`
  } catch {
    /* se rechaza más adelante, al leerla */
  }
  return address
}

/** ¿Es la portada de un tablero de empresa (no una oferta suelta)? */
export function isBoardRoot(url: string): boolean {
  if (!parseAtsUrl(url)) return false
  const u = new URL(url)
  const parts = u.pathname.split("/").filter(Boolean).length
  return /^(boards|job-boards)\.greenhouse\.io$|^jobs\.(lever\.co|ashbyhq\.com)$|^apply\.workable\.com$|smartrecruiters\.com$/.test(u.hostname) ? parts <= 1 : parts === 0 || (parts === 1 && /^(careers|jobs)$/.test(u.pathname.split("/").filter(Boolean)[0]))
}
