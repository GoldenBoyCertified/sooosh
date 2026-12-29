import type { WorkMode } from "./draft"

/**
 * Limpieza DETERMINISTA del título de una oferta (Juan, 28-dic-2026: «muchos títulos no corresponden a un título sino a una parte de la descripción»). Las fuentes mezclan en el campo del título
 * códigos internos («# 16858», «206.»), frases de reclutador («Buscamos…», «Sé parte de X: buscamos a nuestro(a) próximo(a)…»), requisitos («…/SAP /5 años de experiencia»), la modalidad
 * («100 % Remoto») y trozos cortados a mitad de palabra. Esta función deja SOLO el cargo y devuelve aparte lo útil que sacó (modalidad, años, nivel) para mostrarlo en insignias.
 * Nunca inventa: todo lo que devuelve estaba escrito en el título original.
 */
export type RefinedTitle = { title: string; workMode?: WorkMode; years?: { min?: number; max?: number }; seniority?: string; changed: boolean }

const SMALL = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "o", "u", "en", "para", "con", "a", "al", "por", "of", "and", "the", "for", "in", "to", "on", "at", "or"])
const ACRONYM = new Set(["ia", "ti", "ux", "ui", "qa", "bi", "it", "hr", "rrhh", "sap", "sre", "erp", "crm", "api", "seo", "sem", "cto", "cfo", "ceo", "coo", "cio", "iot", "aws", "gcp", "sql", "etl", "pmo", "cx", "ai", "ml", "vp", "ii", "iii", "iv", "ops", "net", "php", "css", "html", "bpo", "tic", "tics", "sig", "gis", "hse", "sst"])

const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu

/** Un título TODO en mayúsculas pasa a «Tipo título»; uno que empieza en minúscula, a mayúscula inicial. */
export function titleCase(s: string): string {
  const letters = s.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "")
  const upper = letters.replace(/[^A-ZÁÉÍÓÚÜÑ]/g, "").length
  if (letters.length > 5 && upper / letters.length > 0.7) {
    let first = true
    return s.toLowerCase().replace(/[\p{L}\p{N}]+/gu, (w, offset: number) => {
      const afterSlash = s[offset - 1] === "/"
      const isFirst = first
      first = false
      if (afterSlash && !ACRONYM.has(w)) return w.length <= 2 ? w : w.charAt(0).toUpperCase() + w.slice(1)
      if (ACRONYM.has(w) || w === "dba" || (w.length <= 3 && /^[a-z]+$/.test(w) && !SMALL.has(w))) return w.toUpperCase()
      if (!isFirst && SMALL.has(w)) return w
      return w.charAt(0).toUpperCase() + w.slice(1)
    })
  }
  return s.charAt(0).toLocaleUpperCase("es") + s.slice(1)
}

const MODE: [RegExp, WorkMode][] = [
  [/\b(?:100\s*%\s*)?(?:remot[oa]|teletrabajo|trabajo remoto|home\s*office|remote|trabajo desde casa|desde casa)\b/i, "remoto"],
  [/\bh[ií]brid[oa]|hybrid\b/i, "hibrido"],
  [/\bpresencial|on-?site\b/i, "presencial"],
]
const modeIn = (s: string): WorkMode | undefined => MODE.find(([re]) => re.test(s))?.[1]

const yearsIn = (s: string): { min?: number; max?: number } | undefined => {
  const r = s.match(/(\d{1,2})\s*(?:-|–|a|y|to)\s*(\d{1,2})\s*\+?\s*(?:años|anos|years|yrs)/i)
  if (r) return { min: Number(r[1]), max: Number(r[2]) }
  const o = s.match(/(\d{1,2})\s*\+?\s*(?:años|anos|years|yrs)/i)
  return o ? { min: Number(o[1]) } : undefined
}

const LEVEL: [RegExp, string][] = [
  [/\b(?:intern|pasante|practicante|trainee|becari[oa]|pr[aá]ctica(?:\s+profesional)?)\b/i, "practicante"],
  [/\b(?:junior|jr\.?|entry[- ]level)\b/i, "junior"],
  [/\b(?:semi[- ]?senior|ssr\.?|mid[- ]?level|middle)\b/i, "semi-senior"],
  [/\b(?:staff|principal|lead|l[ií]der|head of|team lead|tech lead|jefe)\b/i, "lead"],
  [/\b(?:director|vp|vice ?president|gerente general|cto|cfo|ceo|coo)\b/i, "directivo"],
  [/\b(?:senior|sr\.?)(?=\W|$)/i, "senior"],
]
export const seniorityIn = (s: string): string | undefined => LEVEL.find(([re]) => re.test(s))?.[1]

/** Reclutador hablando: «Buscamos…», «¡Buscamos…!», «Sé parte de X: buscamos a nuestro(a) próximo(a)…», «Se requiere…» */
const HIRING = /^[¡!\s]*(?:s[eé] parte de [^:]{2,40}:\s*)?(?:se\s+(?:busca|requiere|necesita|solicita)|buscamos|requerimos|necesitamos|contratamos|estamos\s+(?:buscando|contratando)|busco|buscando|oportunidad(?:es)? (?:como|de)|[uú]nete(?: a [^:]{2,40})? como|vacante(?: de| para)?)\s*:?\s*(?:a\s+)?(?:(?:un|una|el|la|nuestr[oa](?:\(a\))?|pr[oó]xim[oa](?:\(a\))?)\s+)*(?:(?:pr[oó]xim[oa](?:\(a\))?)\s+)?/i

export function refineTitle(raw: string): RefinedTitle {
  let t = raw.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(EMOJI, " ").replace(/\s+/g, " ").trim()
  let workMode: WorkMode | undefined
  let years: RefinedTitle["years"]

  // 0) una primera oración completa: «Excelente oportunidad. Buscamos un diseñador…» → se parte por la oración (el cargo suele ir en la última que habla de buscar)
  const sentences = t.length <= 80 ? [t] : t.split(/(?<=[.!?])\s+(?=[¡¿A-ZÁÉÍÓÚ])/).filter(Boolean)
  if (sentences.length > 1) t = sentences.find((s) => HIRING.test(s)) ?? sentences[0]

  // 1) códigos internos: «# 16858 », «#115 - », «206. », «On -353- 2026 », «Wo 004 »
  t = t
    .replace(/^#\s*\d+\s*[-–:.]?\s*/, "")
    .replace(/^\d{1,4}\s*[.)]\s+(?=\S)/, "")
    .replace(/^[A-Za-z]{2,3}\s*-?\s*\d{3,6}-?(?:\s+20\d\d)?\s+(?=[A-ZÁÉÍÓÚa-z])/, "")
    .replace(/^\[[^\]]{1,20}\]\s*/, "")

  // 2) frases de reclutador al comienzo
  t = t.replace(HIRING, "").replace(/^[¡!\s]+/, "").replace(/[!¡]+\s*$/, "")

  // 3) cola de relleno separada por «//»
  t = t.replace(/\s*\/\/.*$/, "")

  const long = t.length
  // 4) «con experiencia en…», «/5 años de experiencia…» y requisitos pegados al cargo: solo si el título quedaría muy largo
  if (t.length > 70) {
    const tail = t.match(/\s+(?:con\s+(?:experiencia|conocimientos?|formaci[oó]n)\b|-\s+experiencia\b|\|\s*\+?\s*ingl[eé]s\b).*$/i)
    if (tail && tail.index! >= 12) {
      years = yearsIn(tail[0])
      t = t.slice(0, tail.index)
    }
  }
  // «A - B» / «A | B | C» / «A – B» muy largos: el cargo es lo primero; el resto son etiquetas, lugares o requisitos
  // La barra «|» casi siempre separa etiquetas; el guion largo o corto, a veces separa una especialidad que sí es parte del cargo: solo se corta si el título es muy largo.
  const cut = long > 85 ? t.search(/\s+[|–—]\s+|\s+-\s{1,2}(?=\S)/) : long > 62 ? t.search(/\s+\|\s+/) : -1
  if (cut >= 12) {
    const rest = t.slice(cut)
    workMode ??= modeIn(rest)
    years ??= yearsIn(rest)
    t = t.slice(0, cut)
  }
  // «Cargo | Lugar» / «Cargo – Remoto»: aunque sea corto, una modalidad suelta al final se saca a su insignia
  const trailing = t.match(/\s*(?:[|–—-]\s*|\(\s*|\s(?=(?:remoto|remote|h[ií]brido)$))((?:100\s*%\s*)?(?:remot[oa]|teletrabajo|trabajo remoto|home\s*office|h[ií]brid[oa]|presencial|remote|hybrid)[^|()]*)\)?\s*$/i)
  if (trailing && trailing.index! >= 8) {
    workMode ??= modeIn(trailing[1])
    t = t.slice(0, trailing.index)
  }

  t = t.replace(/\s*[-–|]\s*(?:latam|latinoam[eé]rica|worldwide|global|anywhere)\s*$/i, "")
  // 5) lo cortado a mitad: paréntesis sin cerrar y signos colgando
  const opens = (t.match(/\(/g) ?? []).length
  const closes = (t.match(/\)/g) ?? []).length
  if (opens > closes) {
    const at = t.lastIndexOf("(")
    years ??= yearsIn(t.slice(at))
    t = t.slice(0, at).trim()
  }
  t = t.replace(/[\s\-–—|/:,;(]+$/, "").replace(/^[\s\-–—|/:,;)]+/, "").replace(/\s{2,}/g, " ").trim()

  // 6) mayúsculas: TODO EN MAYÚSCULAS → tipo título; «arquitecto de software» → «Arquitecto de software»
  if (t) t = titleCase(t)

  if (!t || t.length < 3) return { title: raw.trim(), changed: false }
  return { title: t, workMode, years, seniority: seniorityIn(t), changed: t !== raw.trim() }
}
