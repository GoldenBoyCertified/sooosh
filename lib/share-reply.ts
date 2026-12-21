import type { AddResult } from "@/lib/offer/add-link"

/** Lo que el Atajo muestra como notificación; si devuelve una dirección, la abre (publicación con varias ofertas). */
export function shareReply(result: AddResult, link: string, origin: string): string {
  const { kind, error, created, title, company } = result.body
  if (kind === "post") return `${origin}/guardar?lista=1&texto=${encodeURIComponent(link)}`
  if (kind === "offer") return `${created ? "Oferta guardada" : "Ya la tenías"}: ${title}${company ? ` · ${company}` : ""}`
  if (kind === "company") return "No se guardó: es la página de empleo de una empresa, no una oferta."
  return `No se pudo guardar. ${error ?? ""}`.trim()
}
