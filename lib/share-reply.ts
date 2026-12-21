import type { AddResult } from "@/lib/offer/add-link"

/** Pide al Atajo el texto de la página abierta (el Atajo compara este comienzo). */
export const NEEDS_PAGE = "PAGINA"

/** El aviso de un resultado: título corto y detalle. `null` si no hay nada que avisar (pide la página o abre la lista). */
export function shareNotice(result: AddResult): { title: string; body: string; url: string } | null {
  const { kind, error, created, title, company, needsPage } = result.body
  if (needsPage || kind === "post") return null
  const saved = "/ofertas?tab=guardados"
  if (kind === "offer") return { title: created ? "Guardada ✅" : "Ya la tenías ↩︎", body: `${title}${company ? ` · ${company}` : ""}`, url: saved }
  if (kind === "company") return { title: "No se guardó ⚠️", body: "Es la página de una empresa, no una oferta.", url: saved }
  return { title: "No se guardó ⚠️", body: error ?? "", url: "/oferta" }
}

/** Lo que el Atajo muestra como notificación; si devuelve una dirección, la abre (publicación con varias ofertas). */
export function shareReply(result: AddResult, link: string, origin: string): string {
  if (result.body.needsPage) return NEEDS_PAGE
  if (result.body.kind === "post") return `${origin}/guardar?lista=1&texto=${encodeURIComponent(link)}`
  const n = shareNotice(result)!
  return `${n.title} ${n.body}`.trim()
}
