import type { AddResult } from "@/lib/offer/add-link"

/** Pide al Atajo el texto de la página abierta (el Atajo compara este comienzo). */
export const NEEDS_PAGE = "PAGINA"

/** Lo que el Atajo muestra como notificación; si devuelve una dirección, la abre (publicación con varias ofertas). */
export function shareReply(result: AddResult, link: string, origin: string): string {
  const { kind, error, created, title, company, needsPage } = result.body
  if (needsPage) return NEEDS_PAGE
  if (kind === "post") return `${origin}/guardar?lista=1&texto=${encodeURIComponent(link)}`
  if (kind === "offer") return `${created ? "Guardada ✅" : "Ya la tenías ↩︎"} ${title}${company ? ` · ${company}` : ""}`
  if (kind === "company") return "No se guardó ⚠️ Es la página de una empresa, no una oferta."
  return `No se guardó ⚠️ ${error ?? ""}`.trim()
}
