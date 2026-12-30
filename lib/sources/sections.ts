import { clip } from "./text"

/**
 * Parte el texto de una oferta en requisitos, tareas y deseables a partir de sus títulos («Requisitos», «Responsabilidades», «Se valora»…)
 * y de sus viñetas. Determinista; si la oferta no tiene títulos ni viñetas, devuelve todo vacío (mejor nada que inventar).
 */
const REQ = /^(qu[eé] necesitas|lo que necesitas|qu[eé] se necesita|what you need|necesitamos|qu[eé] buscamos en ti|required job description|requisitos?|requirements?|qualifications?|lo que buscamos|qu[eé] buscamos|perfil|tu perfil|what we(?:'|’)re looking for|what you(?:'|’)ll bring|what you bring|must[- ]have|experiencia requerida|habilidades requeridas|conocimientos|skills)/i
const RESP = /^(responsabilidades|funciones|tus funciones|qu[eé] har[aá]s|tus tareas|tareas|what you(?:'|’)ll do|responsibilities|your role|the role|day[- ]to[- ]day|en este rol|retos|desaf[ií]os|qu[eé] desaf[ií]os)/i
const NICE = /^(deseable|se valora|valoramos|qu[eé] valoramos|nice to have|bonus|plus|a plus|preferred|ser[ií]a un plus|es un plus)/i
const OTHER = /^(beneficios|benefits|qu[eé] ofrecemos|what we offer|perks|sobre nosotros|about us|acerca de|about the company|nuestra empresa|proceso de selecci[oó]n|our hiring process)/i

type Kind = "req" | "resp" | "nice" | "other"

/** Títulos de más de un estilo («Principales responsabilidades», «¿Cuáles serán tus funciones?», «Requisitos excluyentes:», «Requisitos deseables»). */
const NICE_ANY = /(deseable|se valora|valoramos|nice to have|plus\b)/i
const REQ_ANY = /\b(requisitos?|requirements?|qualifications?|perfil)\b/i
const RESP_ANY = /\b(responsabilidades|funciones|tareas|actividades|responsibilities)\b/i
const OTHER_ANY = /\b(ofrecemos|ofrece|beneficios|benefits|jornada|horario|condiciones|salario|sueldo|remuneraci[oó]n|sobre nosotros|about us|proceso|postula|c[oó]mo aplicar)\b/i

const kindOf = (line: string): Kind | null => {
  const t = line.replace(/[:：*#_¿?]+/g, "").trim()
  if (t.length > 70 || /[.;]$/.test(line.trim()) || t.length < 4) return null
  if (NICE.test(t)) return "nice"
  // «Requisitos deseables» / «Conocimientos deseables»: la palabra «deseable» manda sobre «requisitos» (si no, lo opcional se leería como obligatorio).
  if (NICE_ANY.test(t) && (/[:：?]\s*$/.test(line.trim()) || t.split(/\s+/).length <= 5)) return "nice"
  if (REQ.test(t)) return "req"
  if (RESP.test(t)) return "resp"
  if (OTHER.test(t)) return "other"
  // Título con palabras clave en cualquier posición: solo si TIENE FORMA de título (termina en «:» o «?», o es corto), no una frase suelta.
  const shaped = /[:：?]\s*$/.test(line.trim()) || t.split(/\s+/).length <= 5
  if (!shaped) return null
  if (NICE_ANY.test(t)) return "nice"
  if (OTHER_ANY.test(t)) return "other"
  if (RESP_ANY.test(t)) return "resp"
  if (REQ_ANY.test(t)) return "req"
  // Cualquier otro título con «:» (p. ej. «Condiciones del cargo:») cierra la sección anterior: lo que sigue ya no son sus requisitos.
  return /[:：]\s*$/.test(line.trim()) ? "other" : null
}

export type Sections = { requirements: string[]; responsibilities: string[]; niceToHave: string[] }

/** Viñeta: «•», «·», «*», «-», «–», «—» o «1.» / «1)» seguidos de espacio. */
const BULLET = /^\s*(?:[•·▪●◦*]|[-–—]|\d{1,2}[.)])\s+/

export function splitSections(lines: string[], max = 12): Sections {
  const out: Sections = { requirements: [], responsibilities: [], niceToHave: [] }
  let cur: Kind | null = null
  for (const raw of lines) {
    const m = raw.match(BULLET)
    const bullet = !!m
    const line = m ? raw.slice(m[0].length) : raw
    const k = bullet ? null : kindOf(line)
    if (k) {
      cur = k
      continue
    }
    if (!bullet || !cur || cur === "other") continue
    // «(plus) saber Figma», «(deseable) …»: la viñeta se marca a sí misma como opcional, esté en la sección que esté
    const tag = line.match(/^\(?(?:plus|opcional|deseable|bonus|nice to have)\)?[:\s-]+/i)
    const target = tag ? out.niceToHave : cur === "req" ? out.requirements : cur === "resp" ? out.responsibilities : out.niceToHave
    if (target.length < max) target.push(clip(tag ? line.slice(tag[0].length) : line))
  }
  return out
}

/** Nadie pide más de 30 años de experiencia: una cifra mayor es la edad de la empresa («más de 60 años de trayectoria») y no un requisito (el esquema de la oferta además rechaza > 50 y tiraba todo el lote). */
const MAX_PLAUSIBLE_YEARS = 30

/** «5+ años», «entre 3 y 5 años», «3-5 years»: años de experiencia que piden los requisitos (solo si hay cifra explícita y verosímil). */
export function yearsFrom(lines: string[]): { min?: number; max?: number } | undefined {
  for (const l of lines) {
    const range = l.match(/(\d{1,2})\s*(?:-|–|a|y|to)\s*(\d{1,2})\s*\+?\s*(?:años|anos|years|yrs)/i)
    if (range && Number(range[1]) <= Number(range[2]) && Number(range[2]) <= MAX_PLAUSIBLE_YEARS) return { min: Number(range[1]), max: Number(range[2]) }
    const one = l.match(/(?:m[ií]nimo\s*(?:de)?\s*|al menos\s*|more than\s*|m[aá]s de\s*)?(\d{1,2})\s*\+?\s*(?:años|anos|years|yrs)/i)
    if (one && Number(one[1]) <= MAX_PLAUSIBLE_YEARS) return { min: Number(one[1]) }
  }
  return undefined
}

/**
 * Años de experiencia en TODO el texto (no solo en la sección de requisitos, que muchas ofertas no traen separada): primero los requisitos; si no, cualquier línea que hable de
 * experiencia con una cifra («3+ years of experience», «mínimo 2 años de experiencia»). «Sin experiencia» / «no se requiere experiencia» → 0. Nunca se deduce del cargo.
 */
export function yearsInText(requirements: string[], lines: string[]): { min?: number; max?: number } | undefined {
  const fromReq = yearsFrom(requirements)
  if (fromReq) return fromReq
  const withExp = lines.filter((l) => l.length < 400 && /experienc|experience|trayectoria|background/i.test(l))
  const found = yearsFrom(withExp)
  if (found) return found
  if (lines.some((l) => l.length < 200 && /(sin|no (?:se )?(?:requiere|necesita|exige)|no (?:es )?necesaria?) (?:contar con )?experiencia|no experience (?:required|needed)|entry[- ]level/i.test(l))) return { min: 0 }
  return undefined
}
