import { z } from "zod"
import { detectLanguage } from "@/lib/cv/diagnosis"
import { SYNONYM_GROUPS } from "@/lib/keywords/synonyms"
import { fold } from "@/lib/keywords/normalize"
import { offerSchema, type Offer } from "@/lib/schemas/offer"
import { getProvider } from "./index"

/**
 * Estructuración RÁPIDA de la oferta: el modelo solo indica QUÉ LÍNEAS son el título, la empresa, los requisitos, los deseables
 * y las funciones (números de línea: ≈ 50 tokens de salida en vez de ~180 de JSON); el resto (herramientas, habilidades blandas,
 * idiomas, seniority, años) se deriva sin IA del propio texto. Cada ítem es una línea literal de la oferta: no puede inventar nada.
 * (Un primer diseño pedía una etiqueta por línea, pero el modelo se equivocaba al contar: se medía 10 etiquetas para 13 líneas.)
 */
const idx = z.number().int().min(0)
export const indicesSchema = z.object({
  title: idx,
  company: idx.nullish(),
  requirements: z.array(idx),
  niceToHave: z.array(idx),
  responsibilities: z.array(idx),
})
export type LineIndices = z.infer<typeof indicesSchema>

export const LABEL_PROMPT = `Recibes las líneas numeradas de una oferta de trabajo. Devuelve los NÚMEROS de línea de cada parte:
{"title": línea del título del puesto, "company": línea con el nombre de la empresa (o null), "requirements": [líneas de requisitos obligatorios], "niceToHave": [líneas de lo deseable o que "se valora"], "responsibilities": [líneas de funciones o responsabilidades]}
No incluyas encabezados como «Requisitos:» o «Responsabilidades:», ni beneficios, ni cómo postular, ni hashtags. Una línea con varias cosas va en la parte principal. Responde únicamente con el JSON.`

const strip = (l: string) => l.replace(/^\s*(?:[-–—•·*▪◦►✓●○■□>]|\p{Extended_Pictographic}\uFE0F?|\d{1,2}[.)])\s+/u, "").replace(/\s+/g, " ").trim()

/** «Estamos contratando: Analista de Datos en Initech (híbrido, Lima).» → { title, company } */
export function splitTitleLine(line: string): { title: string; company?: string } {
  let t = strip(line).replace(/[.]+$/, "")
  const colon = t.indexOf(":")
  if (colon > 0 && t.slice(0, colon).split(/\s+/).length <= 5) t = t.slice(colon + 1).trim()
  t = t.replace(/\s*\([^)]*\)\s*$/, "").trim()
  const m = t.match(/^(.+?)\s+(?:en|at|@|—|–|-|\|)\s+(.+)$/i)
  return m ? { title: m[1].trim(), company: m[2].trim() } : { title: t }
}

const LANGS = ["inglés", "ingles", "english", "español", "spanish", "francés", "frances", "french", "alemán", "aleman", "german", "portugués", "portugues", "portuguese", "italiano", "chino", "mandarín"]
const CEFR = /\b[ABC][12]\b/
const LEVEL = /\b([ABC][12])\b|\b(básico|basico|intermedio|avanzado|fluido|nativo|bilingüe|bilingue|basic|intermediate|advanced|fluent|native)\b/i

export function languagesIn(lines: string[]): Offer["languagesRequired"] {
  const out: NonNullable<Offer["languagesRequired"]> = []
  for (const l of lines) {
    for (const lang of LANGS) {
      const i = fold(l).indexOf(lang)
      if (i < 0) continue
      const name = l.slice(i, i + lang.length)
      const after = l.slice(i + lang.length, i + lang.length + 30)
      const level = after.match(CEFR)?.[0] ?? after.match(LEVEL)?.[0]
      if (!out.some((o) => fold(o.language) === lang)) out.push({ language: name[0].toUpperCase() + name.slice(1), ...(level ? { level } : {}) })
    }
  }
  return out
}

const SOFT = SYNONYM_GROUPS.flat().filter((s) => /comunicaci|liderazgo|leadership|communication|trabajo en equipo|teamwork|resolución|problem solving|colabora|proactiv|adaptab|organizaci|creatividad|empat/i.test(s))
export function softSkillsIn(text: string): string[] {
  const f = fold(text)
  return [...new Set(SOFT.filter((s) => f.includes(fold(s))))].slice(0, 8)
}

const NOT_TOOL = new Set(["inglés", "español", "requisitos", "se", "experiencia", "conocimientos", "dominio", "estudios", "responsabilidades", "ofrecemos", "envía", "buscamos"])
/** Herramientas/tecnologías: secuencias de palabras con mayúscula o siglas que NO abren la línea. */
export function toolsIn(lines: string[]): string[] {
  const out = new Set<string>()
  for (const raw of lines) {
    const words = strip(raw).split(/\s+/)
    let run: string[] = []
    let startsAtLineStart = false
    const flush = () => {
      // La primera palabra de la línea suele ser solo mayúscula inicial ("Dominio de…"): solo cuenta si forma secuencia ("Power BI").
      if (run.length && !(startsAtLineStart && run.length === 1)) out.add(run.join(" ").replace(/[.,;:)]+$/, ""))
      run = []
      startsAtLineStart = false
    }
    words.forEach((w, i) => {
      const clean = w.replace(/[.,;:()]+$/g, "")
      const tech = /^(?:[A-Z][\w+#./-]*|[A-Z]{2,}|\w+\.js|\w*[+#]+)$/.test(clean) && !NOT_TOOL.has(fold(clean)) && clean.length > 1
      if (tech) {
        if (run.length === 0) startsAtLineStart = i === 0
        run.push(clean)
      } else flush()
    })
    flush()
  }
  return [...out].filter((t) => !LANGS.includes(fold(t))).slice(0, 14)
}

const SENIORITY: [RegExp, NonNullable<Offer["seniority"]>][] = [
  [/practicante|pasante|trainee|intern(ship)?/i, "practicante"],
  [/semi[- ]?senior|\bssr\b/i, "semi-senior"],
  [/(?<!semi[- ]?)\bsenior\b|\bsr\.?\b/i, "senior"],
  [/\bjunior\b|\bjr\b/i, "junior"],
  [/\blead\b|l[ií]der|\bhead\b|principal|jefe/i, "lead"],
  [/director|gerente|\bvp\b/i, "directivo"],
]
export function seniorityIn(text: string): Offer["seniority"] {
  return SENIORITY.find(([re]) => re.test(fold(text)))?.[1]
}
export function yearsIn(text: string): Offer["yearsExperience"] {
  const range = text.match(/(\d{1,2})\s*(?:a|-|–|y)\s*(\d{1,2})\s*(?:años|years)/i)
  if (range) return { min: +range[1], max: +range[2] }
  const one = text.match(/(\d{1,2})\s*\+?\s*(?:años|years)/i)
  return one ? { min: +one[1] } : undefined
}

/** Títulos de sección: la línea ENTERA es el título (así «Experience directly managing recruiters» o «Perfil comercial con 3 años» no se descartan). */
const HEADING_WHOLE = new RegExp(
  "^(?:about(?: the)?(?: role| us| you| the (?:job|team|company))?|qualifications?|requirements?|experience|responsibilities|key responsibilities|skills|nice to have|must have|benefits|perks" +
    "|what you(?:'|’)?(?:ll)? (?:will )?(?:be )?(?:do|doing|bring|need|have|get|own|work on)|what we (?:offer|are looking for|look for)|who you are|who we are|why (?:join|you)" +
    "|the (?:challenge|role|opportunity|position|team|mission|impact)|your (?:role|mission|impact|day|profile|skills|responsibilities)|how you(?:'|’)?ll|in this role" +
    "|sobre (?:el )?(?:cargo|rol|nosotros|ti)|requisitos?|responsabilidades|funciones|beneficios|perfil|experiencia|el desaf[ií]o|tu misi[oó]n|qu[eé] har[aá]s|qu[eé] ofrecemos)$",
  "i",
)
/** Un título de sección que el modelo marcó como si fuera un requisito o una tarea («Qualifications», «What You Will Be Doing», «THE CHALLENGE», «*Programación:»). Medido el 29-nov-2026 con qwen2.5 3B y 7B. */
export function isHeadingLine(line: string): boolean {
  const t = line.replace(/^[*#_\-–•\s]+/, "").trim()
  if (/[:：]$/.test(t)) return true
  const bare = t.replace(/[.!?]+$/, "")
  if (HEADING_WHOLE.test(bare)) return true
  // Título en MAYÚSCULAS («YOUR IMPACT»): una sigla suelta («SQL») o una sola palabra no cuentan.
  const words = bare.split(/\s+/)
  return words.length >= 2 && words.length <= 6 && bare === bare.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3}/.test(bare) && !/\d/.test(bare)
}

/** Frase de presentación de la empresa que el modelo marcó como requisito («At Alan, every decision…», «Our health services…»). No dice qué se pide. */
export function isIntroLine(line: string): boolean {
  const t = line.trim()
  return /^[Aa]t [A-Z][\w&.'-]*(?: [A-Z][\w&.'-]*)?,/.test(t) || /^[Oo]ur (?:mission|vision|health|company|team|purpose|story|values)\b/.test(t) || /^[Ww]e(?:'|’)re (?:a|an|the) /.test(t) || /^[Ww]e are (?:a|an|the) /.test(t) || /^[Ss]omos (?:una|un) /.test(t)
}

/** Arma la oferta a partir de los números de línea. Devuelve null si el resultado no es utilizable (→ respaldo JSON). */
export function offerFromIndices(lines: string[], ix: LineIndices): Offer | null {
  const valid = (n: number | null | undefined): n is number => n != null && n >= 0 && n < lines.length
  const take = (xs: number[]) => [...new Set(xs.filter(valid))].sort((a, b) => a - b).map((i) => strip(lines[i])).filter((x) => x.length >= 3 && !isHeadingLine(x) && !isIntroLine(x))
  if (!valid(ix.title)) return null
  const { title, company: fromTitle } = splitTitleLine(lines[ix.title])
  const company = valid(ix.company) ? strip(lines[ix.company]) : fromTitle
  const requirements = take(ix.requirements)
  const niceToHave = take(ix.niceToHave)
  const responsibilities = take(ix.responsibilities)
  if (requirements.length + niceToHave.length + responsibilities.length === 0) return null
  const body = [...requirements, ...niceToHave]
  const all = lines.join("\n")
  return offerSchema.parse({
    title,
    company,
    language: detectLanguage(all).lang,
    seniority: seniorityIn(`${title}\n${all}`),
    yearsExperience: yearsIn(all),
    requirements,
    niceToHave,
    responsibilities,
    tools: toolsIn(body),
    softSkills: softSkillsIn(all),
    languagesRequired: languagesIn(body),
  })
}

type Section = "req" | "nice" | "resp" | "other"
/**
 * Títulos de sección SIN modelo (1-dic-2026). Una línea corta, sin punto final, que abre una sección conocida («Habilidades / Conocimientos obligatorios», «Conocimientos deseables»,
 * «Responsabilidades», «Qué harás», «Se valora»…). Un requisito que empieza igual («Conocimientos de DocuWare») no cuenta: los títulos no llevan «de», «en», «con» ni «para».
 */
export function sectionOf(line: string): Section | null {
  const t = fold(line.replace(/^[*#_\-–•\s]+/, "").replace(/[:：\s]+$/, ""))
  if (!t || t.length > 60 || /[.;]$/.test(t) || t.split(/\s+/).length > 7) return null
  if (/^(conocimientos |habilidades |requisitos |requerimientos )?(deseables?|opcionales?)$|^(se valora|valoramos|nice to have|es un plus|adicionales?)\b/.test(t)) return "nice"
  if (/^(responsabilidades|funciones|actividades|que haras|tus funciones|tus responsabilidades|responsibilities|key responsibilities|what you(?:'|’)?ll do)$/.test(t)) return "resp"
  if (/^(requisitos?|requerimientos|perfil|habilidades|conocimientos|que (?:buscamos|piden|necesitamos)|requirements|qualifications|must have)\b(?!.*\b(?:de|en|del|con|para|y)\b)|^requisitos? (?:del|para el) (?:cargo|puesto)$/.test(t)) return "req"
  if (/^(descripcion|detalles del empleo|beneficios|ofrecemos|que ofrecemos|como postular|como aplicar|sobre|about|acerca)\b/.test(t) && !/\b(?:de|del)\s+\w+\s+\w+\s+\w+/.test(t)) return "other"
  return null
}

/** Reparte las líneas en título, requisitos, deseables y funciones con solo los títulos de sección. `null` si el texto no los tiene claros (entonces decide el modelo). */
export function labelByHeadings(lines: string[]): LineIndices | null {
  if (lines.length < 4 || sectionOf(lines[0])) return null
  const ix: LineIndices = { title: 0, company: null, requirements: [], niceToHave: [], responsibilities: [] }
  let cur: Section | null = null
  const seen = new Set<Section>()
  for (let i = 1; i < lines.length; i++) {
    const sec = sectionOf(lines[i])
    if (sec) {
      cur = sec
      seen.add(sec)
      continue
    }
    if (cur === "req") ix.requirements.push(i)
    else if (cur === "nice") ix.niceToHave.push(i)
    else if (cur === "resp") ix.responsibilities.push(i)
  }
  // Solo se acepta con requisitos y al menos funciones o deseables: así el reparto es el de la oferta y no un acierto casual.
  if (ix.requirements.length === 0 || ix.responsibilities.length + ix.niceToHave.length === 0) return null
  return ix
}

export async function labelOffer(text: string, signal?: AbortSignal, opts: { rules?: boolean } = {}): Promise<{ offer: Offer | null; lines: string[]; ms: number; meta?: { provider: string; model: string; ms: number; attempts: number } }> {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 120)
  const t0 = Date.now()
  // Solo si se pide (`rules`, texto ya aislado por el favorito) y hay títulos de sección claros no hace falta el modelo (≈ 8 s menos): el reparto sale del propio texto.
  if (opts.rules === true) {
    const byRules = labelByHeadings(lines)
    const offer = byRules ? offerFromIndices(lines, byRules) : null
    if (offer) return { offer, lines, ms: Date.now() - t0, meta: { provider: "reglas", model: "reglas", ms: 0, attempts: 0 } }
  }
  const numbered = lines.map((l, i) => `${i}: ${l}`).join("\n")
  const { data, meta } = await getProvider().generateStructured({ system: LABEL_PROMPT, user: `Líneas:\n${numbered}`, schema: indicesSchema, signal, options: { numPredict: 300 } })
  return { offer: offerFromIndices(lines, data), lines, ms: Date.now() - t0, meta }
}
