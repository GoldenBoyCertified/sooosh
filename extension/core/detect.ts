/**
 * Clasifica los campos de un formulario: ¿qué dato del perfil pide cada uno? Reglas, nunca IA. Orden de decisión:
 *  1. Lo SENSIBLE manda sobre todo (Principio 5 del plan): se reconoce para NO llenarlo jamás.
 *  2. Archivos: solo currículum o carta de presentación, y solo si lo dicen el id, el nombre o la etiqueta.
 *  3. Radios, casillas y áreas de texto nunca son datos del perfil (la etiqueta de un radio es su RESPUESTA, no la pregunta).
 *  4. Señales, de la más fuerte a la más débil: `autocomplete`, `type`, etiqueta, `name`/`id`, `placeholder`.
 *     - Si dos señales fuertes se contradicen, el campo queda como «otro» (ante la duda no se llena).
 *     - Una señal solo del `name`/`id` NO basta si la etiqueta dice algo que no reconocemos (medido en Fase 0: un enlace llamado «Kavak» con `name=urls[Other]`).
 *  5. Contexto del formulario: «Nombre/Nome/Name» solos son el nombre de pila si hay un campo de apellido y el nombre completo si no.
 * El vocabulario vive en `dictionary.ts`.
 */
import {
  AMBIGUOUS_NAME,
  AUTOCOMPLETE,
  coreLabel,
  LABELS,
  NAME_TOKENS,
  NEVER_RULES,
  norm,
  OPTION_RULES,
} from "./dictionary"
import type { RawField } from "./fields"

export type FillKind =
  | "full_name"
  | "first_name"
  | "last_name"
  | "email"
  | "phone"
  | "phone_prefix"
  | "country"
  | "city"
  | "location"
  | "linkedin"
  | "github"
  | "twitter"
  | "website"
  | "current_company"
  | "current_title"
  | "english_level"
  | "resume_file"
  | "cover_letter_file"

/** Tipos que NUNCA se llenan solos. */
export type NeverKind =
  | "gender"
  | "race_ethnicity"
  | "veteran"
  | "disability"
  | "pronouns"
  | "lgbtq"
  | "work_authorization"
  | "salary"
  | "notice_period"
  | "national_id"
  | "consent"

export type Kind = FillKind | NeverKind | "other"
export type Detection = {
  kind: Kind
  score: number
  via: string
  /** Para github, linkedin y twitter: si el campo pide el enlace entero o solo el nombre de usuario. */
  format?: "url" | "handle"
}

export const FILL_KINDS: ReadonlySet<string> = new Set<FillKind>([
  "full_name", "first_name", "last_name", "email", "phone", "phone_prefix", "country", "city", "location", "linkedin", "github", "twitter", "website", "current_company", "current_title", "english_level", "resume_file", "cover_letter_file",
])
export const NEVER_KINDS: ReadonlySet<string> = new Set<NeverKind>([
  "gender", "race_ethnicity", "veteran", "disability", "pronouns", "lgbtq", "work_authorization", "salary", "notice_period", "national_id", "consent",
])

export { norm }

/** Confianza a partir de la cual un dato llenado se marca «Seguro»; por debajo queda «Revisa». */
export const SEGURO = 0.85

// --- 1. Sensible ---
function detectNever(f: RawField): NeverKind | null {
  const label = norm(f.label)
  for (const [kind, re] of NEVER_RULES) if (re.test(label)) return kind as NeverKind
  // Las respuestas de un grupo o desplegable CORTO delatan lo sensible. Una lista larga (países, universidades) no se mira: «Isle of Man» no es un género.
  const opts = f.options.map(norm).filter(Boolean)
  if (opts.length >= 2 && opts.length <= 14) {
    for (const [kind, re] of OPTION_RULES) {
      const hits = opts.filter((o) => re.test(o)).length
      if (hits >= (kind === "gender" ? 2 : 1)) return kind as NeverKind
    }
  }
  return null
}

/** Un `select` con una lista de países es un campo de país aunque su etiqueta diga «location». */
const looksLikeCountryList = (options: string[]) => {
  const n = options.map(norm)
  return n.length >= 20 && (n.includes("afghanistan") || n.includes("colombia") || n.includes("united states"))
}

function detectFile(f: RawField): Detection {
  const t = norm(`${f.id} ${f.name} ${f.label} ${f.key}`)
  const resume = /\b(resume|cv|curriculum|hoja de vida|curriculo)\b/.test(t)
  const cover = /\b(cover|carta de presentacion|carta)\b/.test(t)
  if (resume) return { kind: "resume_file", score: 0.9, via: "archivo: currículum" }
  if (cover) return { kind: "cover_letter_file", score: 0.9, via: "archivo: carta" }
  return { kind: "other", score: 0, via: "archivo sin pista" }
}

type Signal = { kind: FillKind; score: number; via: string }
type One = Detection & { ambiguous?: boolean }

function detectOne(f: RawField): One {
  const never = detectNever(f)
  if (never) return { kind: never, score: 1, via: "sensible" }

  if (f.type === "file") return detectFile(f)
  if (f.group || f.type === "radio" || f.type === "checkbox" || f.tag === "textarea") return { kind: "other", score: 0, via: "no es dato del perfil" }
  if (f.tag === "button") return { kind: "other", score: 0, via: "botón" }

  const label = norm(f.label)
  if (label === "search" || label === "buscar" || label === "pesquisar") return { kind: "other", score: 0, via: "control interno" }
  // Un select cuyas opciones son prefijos telefónicos («🇦🇷 +54», «Colombia +57») es el selector de prefijo del teléfono, aunque su etiqueta no diga nada.
  if (f.tag === "select" && f.options.length >= 5 && f.options.filter((o) => /\+\d{1,4}(?!\d)/.test(o)).length >= f.options.length * 0.6) {
    return { kind: "phone_prefix", score: 0.9, via: "opciones de prefijo" }
  }
  const core = coreLabel(f.label)

  const strong: Signal[] = []
  const ac = f.autocomplete.split(/\s+/).pop() ?? ""
  if (AUTOCOMPLETE[ac]) strong.push({ kind: AUTOCOMPLETE[ac] as FillKind, score: 1, via: "autocomplete" })
  if (f.type === "email") strong.push({ kind: "email", score: 0.95, via: "type=email" })
  if (f.type === "tel") strong.push({ kind: "phone", score: 0.95, via: "type=tel" })

  const byLabel = LABELS.find(([, re]) => re.test(core))
  const ambiguous = AMBIGUOUS_NAME.has(core)
  if (byLabel) strong.push({ kind: byLabel[0] as FillKind, score: 0.9, via: "etiqueta" })

  const nameTok = norm(f.name || f.id)
  const byName = NAME_TOKENS.find(([re]) => re.test(nameTok))
  const nameSignal: Signal | null = byName ? { kind: byName[1] as FillKind, score: 0.85, via: "name/id" } : null

  // Solo el nombre del campo, y la etiqueta dice algo que no reconocemos: no se llena (un enlace llamado «Kavak» con `name=urls[Other]`).
  if (!strong.length && nameSignal && !ambiguous) {
    if (core) return { kind: "other", score: 0, via: "name sin apoyo de la etiqueta" }
    strong.push({ ...nameSignal, score: 0.8 }) // sin etiqueta no hay con qué contradecirlo, pero queda en «Revisa»
  } else if (nameSignal) {
    strong.push(nameSignal)
  }

  if (!strong.length && ambiguous) return { kind: "full_name", score: 0.9, via: "etiqueta ambigua", ...({ ambiguous: true } as object) }

  if (!strong.length) {
    const ph = LABELS.find(([, re]) => re.test(coreLabel(f.placeholder)))
    if (ph) strong.push({ kind: ph[0] as FillKind, score: 0.6, via: "placeholder" })
  }
  if (!strong.length) return { kind: "other", score: 0, via: "sin señal" }

  // Dos señales que se contradicen → no se llena. (Una etiqueta ambigua cede ante cualquier otra señal.)
  const kinds = new Set(strong.map((s) => s.kind))
  if (kinds.size > 1) return { kind: "other", score: 0, via: `conflicto: ${[...kinds].join(" / ")}` }

  const best = strong.reduce((a, b) => (b.score > a.score ? b : a))
  const score = strong.length > 1 ? Math.min(1, best.score + 0.05) : best.score
  let kind: FillKind = best.kind
  if (kind === "location" && looksLikeCountryList(f.options)) kind = "country"
  const out: Detection = { kind, score, via: strong.map((s) => s.via).join(" + ") }
  if (kind === "github" || kind === "linkedin" || kind === "twitter") {
    if (/\b(username|handle|usuario|nombre de usuario)\b/.test(label)) out.format = "handle"
  }
  return out
}

/** Clasifica TODOS los campos del formulario, porque algunos solo se entienden en contexto («Nome» junto a «Sobrenome»). */
export function detectAll(fields: RawField[]): Detection[] {
  const first = fields.map(detectOne)
  // Un único campo de archivo sin ninguna pista (Eightfold, el de Mercado Libre) en un formulario con correo: casi siempre es el currículum, pero queda en «Revisa».
  const bare = first.map((d, i) => (d.via === "archivo sin pista" ? i : -1)).filter((i) => i >= 0)
  if (bare.length === 1 && !first.some((d) => d.kind === "resume_file") && first.some((d) => d.kind === "email")) first[bare[0]] = { kind: "resume_file", score: 0.7, via: "único archivo del formulario" }
  const hasLast = first.some((d) => d.kind === "last_name")
  return first.map((d) => {
    if (!d.ambiguous) return d
    const kind: FillKind = hasLast ? "first_name" : "full_name"
    return { kind, score: d.score, via: `${d.via} + contexto: ${hasLast ? "hay apellido" : "sin apellido"}` }
  })
}

/** Un solo campo, sin contexto (para pruebas y usos simples). */
export function detect(f: RawField): Detection {
  return detectAll([f])[0]
}
