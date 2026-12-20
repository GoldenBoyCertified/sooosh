import { classifyRole, isTechFamily } from "@/lib/jobs/classify"

/**
 * Una PUBLICACIÓN de LinkedIn que anuncia una vacante no trae título ni empresa como una oferta: salen de sus propias frases («Buscamos X para…»,
 * «En Acme estamos buscando…»). Nada se inventa: si no hay una frase de cargo, el título es la primera línea de la publicación.
 */
const HIRING = /\b(buscamos|buscando|contratando|hiring|vacante|we['’]?re looking|estamos sumando|seguimos sumando|oportunidad laboral|únete)\b/i
const AFTER = /(?:buscamos|estamos buscando|estoy buscando|en b[úu]squeda de|hiring|looking for|vacante(?: de| para)?:?|posici[óo]n:|cargo:)\s+(?:(?:un|una|an|a)(?:\/a)?\s+)?([^\n!¡?.,;|()]{4,90})/gi
const TAIL = /\s+(?:para|que|con|en|to|for|at|with)\s+.*$/i

const tidy = (s: string) => s.replace(/[^\p{L}\p{N}+#)]+$/u, "").replace(/^[^\p{L}\p{N}]+/u, "").trim()
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function postRole(text: string): string | null {
  for (const m of text.matchAll(AFTER)) {
    const role = tidy(m[1].replace(TAIL, ""))
    if (role.length >= 4 && isTechFamily(classifyRole({ title: role }).family)) return capital(role)
  }
  return null
}

export function postCompany(text: string): string | undefined {
  return text.match(/(?:^|[\s¡!.])En ([A-ZÁÉÍÓÚÑ][\p{L}\p{N}&.-]{1,30}(?: [A-ZÁÉÍÓÚÑ][\p{L}\p{N}&.-]{1,30}){0,2}),? (?:estamos|buscamos|seguimos)/u)?.[1]
}

/** Por la dirección y no por cómo se leyó: LinkedIn entrega versiones distintas de la misma página. */
export const isLinkedInPost = (url: string | undefined): boolean => !!url && /^https?:\/\/([\w-]+\.)?linkedin\.com\/(posts|feed\/update)\//i.test(url)

/** `null` si la publicación no anuncia una búsqueda de personal. */
export function readPost(text: string): { title: string; company?: string } | null {
  if (!HIRING.test(text)) return null
  const first = tidy(text.split("\n").map((l) => l.trim()).find((l) => /\p{L}{3}/u.test(l)) ?? "")
  const title = postRole(text) ?? capital(first.slice(0, 120))
  return title ? { title, company: postCompany(text) } : null
}
