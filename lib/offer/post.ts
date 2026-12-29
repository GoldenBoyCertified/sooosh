import { classifyRole, isTechFamily } from "@/lib/jobs/classify"
import { titleCase } from "@/lib/jobs/title"

/**
 * Una PUBLICACIÓN de LinkedIn que anuncia una vacante no trae título ni empresa como una oferta: salen de sus propias frases («Buscamos X para…»,
 * «En Acme estamos buscando…»). Nada se inventa: si no hay una frase de cargo, el título es la primera línea de la publicación.
 */
const HIRING = /\b(buscamos|buscando|contratando|hiring|vacante|we['’]?re looking|estamos sumando|seguimos sumando|oportunidad laboral|únete|estamos contratando|contratamos|postúlate|requisitos|sumar al equipo|nueva oportunidad|env[ií]a(?:me)? tu (?:cv|hoja de vida))\b/i
const AFTER = /(?:te estamos buscando|buscamos|estamos contratando|contratamos|contratando|estamos buscando|estoy buscando|en b[úu]squeda de|hiring|looking for|vacante(?: de| para)?:?|posici[óo]n:|cargo:)[\s!¡:]+(?:(?:un|una|an|a)(?:\/a)?\s+)?([^\n!¡?.,;|()]{4,90})/gi
const TAIL = /\s+(?:para|que|con|en|to|for|at|with|donde|porque|ya que|el proyecto|la empresa|el equipo)\s+.*$/i
/** «talento UX/UI Designer», «perfiles de Data»: lo genérico que antecede al cargo no es parte de él. */
const GENERIC = /^(?:talentos?|perfil(?:es)?|profesional(?:es)?|personas?|candidat[oa]s?|gente|alguien)\s+(?:(?:de|en|como|para)\s+)?/i

const tidy = (s: string) => s.replace(/[^\p{L}\p{N}+#)]+$/u, "").replace(/^[^\p{L}\p{N}]+/u, "").trim()
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function postRole(text: string): string | null {
  for (const m of text.matchAll(AFTER)) {
    const role = tidy(m[1].replace(GENERIC, "").replace(TAIL, ""))
    if (role.length >= 4 && isTechFamily(classifyRole({ title: role }).family)) return titleCase(capital(role))
  }
  return null
}

export function postCompany(text: string): string | undefined {
  return text.match(/(?:^|[\s¡!.])En ([A-ZÁÉÍÓÚÑ][\p{L}\p{N}&.-]{1,30}(?: [A-ZÁÉÍÓÚÑ][\p{L}\p{N}&.-]{1,30}){0,2}),? (?:estamos|buscamos|seguimos)/u)?.[1]
}

/** Por la dirección y no por cómo se leyó: LinkedIn entrega versiones distintas de la misma página. */
export const isLinkedInPost = (url: string | undefined): boolean => !!url && /^https?:\/\/([\w-]+\.)?linkedin\.com\/(posts|feed\/update)\//i.test(url)

const GREETING = /^(?:hola|buen[oa]s?|saludos|red\b|comunidad|estimad|queridos?|amigos|hello|hi\b|hey\b|good (?:morning|afternoon|evening)|feliz|felices|¡?feliz)/i
const DECOR = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u2600-\u27BF]/gu

/**
 * El cargo escrito en SU PROPIA LÍNEA, como casi todas las publicaciones de reclutadores («🎅 DISEÑADOR UX/UI ☃»): una línea corta, sin punto final, que es un cargo reconocible.
 * Gana la que va decorada o en mayúsculas (es la que el autor quiso destacar); si no, la primera. Caso real (28-dic-2026): «Red, excelente tarde / Estamos en búsqueda de la siguiente vacante: / DISEÑADOR UX/UI»
 * se guardaba con el saludo como título porque «la siguiente vacante» no es un cargo.
 */
export function postHeadline(text: string): string | null {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 18)
  const found: { role: string; rank: number; tech: boolean }[] = []
  for (const raw of lines) {
    const decorated = DECOR.test(raw)
    DECOR.lastIndex = 0
    const l = tidy(raw.replace(DECOR, " ").replace(/\s+/g, " ").replace(/^(?:vacante|puesto|cargo|posici[oó]n|rol|role|position)\s*:\s*/i, ""))
    if (l.length < 4 || l.length > 80 || l.split(" ").length > 9 || /[.:;]$/.test(raw.replace(DECOR, "").trim()) || GREETING.test(l) || HIRING.test(l)) continue
    const family = classifyRole({ title: l }).family
    if (family === "otros") continue
    const caps = l === l.toUpperCase() && /\p{L}{3}/u.test(l)
    found.push({ role: l, rank: decorated || caps ? 0 : 1, tech: isTechFamily(family) })
  }
  const best = found.sort((a, b) => Number(b.tech) - Number(a.tech) || a.rank - b.rank)[0]
  return best ? titleCase(best.role) : null
}

/** `null` si la publicación no anuncia una búsqueda de personal. */
export function readPost(text: string): { title: string; company?: string } | null {
  if (!HIRING.test(text)) return null
  // Sin cargo reconocible, la primera línea que NO sea un saludo («Red, excelente tarde»).
  const lines = text.split("\n").map((l) => tidy(l.replace(DECOR, " ").replace(/\s+/g, " ").trim())).filter((l) => /\p{L}{3}/u.test(l))
  const first = lines.find((l) => !GREETING.test(l)) ?? lines[0] ?? ""
  // Un título nunca es una oración: si lo único que hay es una frase, se pone uno neutro y la revisión con Ollama (en el Mac) lo corrige después.
  const sentence = first.length > 70 || first.split(" ").length > 9 || /\b(?:estamos|buscamos|busco|hola|escr[ií]b|te invito|compart)/i.test(first)
  const title = postRole(text) ?? postHeadline(text) ?? (sentence ? "Vacante de LinkedIn" : capital(first.slice(0, 120)))
  return title ? { title, company: postCompany(text) } : null
}

export type PostItem = { url: string; title: string; text: string; tech: boolean }

const JOB_LINK = /https?:\/\/(?:lnkd\.in\/[\w-]+|(?:[\w-]+\.)?linkedin\.com\/jobs\/view\/[\w%/-]+)/i
const SEPARATOR = /^[.·•\-–—_\s]*$/

/** Las ofertas de una publicación que enlaza varias: el párrafo que precede a cada enlace es la suya. Con menos de dos no es una lista. */
export function postItems(text: string): PostItem[] {
  const items = new Map<string, PostItem>()
  let block: string[] = []
  for (const line of text.split("\n").map((l) => l.trim())) {
    const url = line.match(JOB_LINK)?.[0]
    if (!url) {
      if (SEPARATOR.test(line)) {
        if (block.length) block.push("")
      } else block.push(line)
      continue
    }
    const before = line.slice(0, line.indexOf(url))
    const paragraph = [...block, before].join("\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).pop() ?? ""
    const title = tidy(paragraph.split("\n")[0]?.replace(/^\s*\d{1,2}\s*[.)-]\s*/, "") ?? "").slice(0, 160)
    if (title && !items.has(url)) items.set(url, { url, title, text: paragraph.slice(0, 1500), tech: isTechFamily(classifyRole({ title }).family) })
    block = []
  }
  return items.size >= 2 ? [...items.values()].slice(0, 25) : []
}

/** `lnkd.in` hacia otro sitio no redirige: muestra un aviso de «enlace externo» con la dirección. Devuelve esa dirección. */
export function externalTarget(page: { finalUrl?: string; text: string }): string | null {
  if (!/^https?:\/\/lnkd\.in\//i.test(page.finalUrl ?? "") || !/external link|not on LinkedIn|enlace externo/i.test(page.text)) return null
  return page.text.match(/https?:\/\/(?![\w.-]*linkedin\.com|lnkd\.in)[^\s<>"']+/i)?.[0] ?? null
}

/**
 * El texto que el Atajo lee de la página abierta en Safari (publicaciones que LinkedIn no entrega sin sesión): se queda solo con la publicación,
 * sin la cabecera del autor ni las reacciones y comentarios.
 */
export function trimPageText(raw: string): string {
  const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean)
  const time = lines.slice(0, 30).findLastIndex((l) => /^\d+\s*(min|h|d|sem\.?|mes(es)?|m|w|años?)\b.{0,20}•/i.test(l))
  const body = lines.slice(time + 1)
  const end = body.findIndex((l) => /^(recomendar|me gusta|comentar|like|comment|\d+ comentarios?|\d+ comments?|añadir un comentario|add a comment)\b/i.test(l))
  return (end < 0 ? body : body.slice(0, end)).join("\n").slice(0, 6000)
}
