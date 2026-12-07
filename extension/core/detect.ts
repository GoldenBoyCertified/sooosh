/**
 * Clasifica un campo: ¿qué dato del perfil pide? (Línea base de la Fase 0; la Fase 1 la amplía y la mide.)
 * Reglas, nunca IA. Orden de decisión:
 *  1. Lo SENSIBLE manda sobre todo (Principio 5 del plan): se reconoce para NO llenarlo jamás.
 *  2. Archivos: solo currículum o carta de presentación, y solo si lo dicen el id, el nombre o la etiqueta.
 *  3. Radios y casillas nunca son datos del perfil (su etiqueta es la respuesta, no la pregunta).
 *  4. Señales, de la más fuerte a la más débil: `autocomplete`, `type`, `name`/`id`, etiqueta, `placeholder`.
 *     Si dos señales fuertes se contradicen, el campo queda como «otro» (ante la duda no se llena).
 */
import type { RawField } from "./fields"

export type FillKind =
  | "full_name"
  | "first_name"
  | "last_name"
  | "email"
  | "phone"
  | "country"
  | "city"
  | "location"
  | "linkedin"
  | "github"
  | "twitter"
  | "website"
  | "current_company"
  | "current_title"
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
export type Detection = { kind: Kind; score: number; via: string }

export const FILL_KINDS: ReadonlySet<string> = new Set<FillKind>([
  "full_name", "first_name", "last_name", "email", "phone", "country", "city", "location", "linkedin", "github", "twitter", "website", "current_company", "current_title", "resume_file", "cover_letter_file",
])
export const NEVER_KINDS: ReadonlySet<string> = new Set<NeverKind>([
  "gender", "race_ethnicity", "veteran", "disability", "pronouns", "lgbtq", "work_authorization", "salary", "notice_period", "national_id", "consent",
])

/** Minúsculas, sin tildes y sin signos: «Teléfono (móvil)*» → «telefono movil». */
export const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim()

// --- 1. Sensible (es / en / pt). El orden importa: lo más específico primero. ---
const NEVER_RULES: [NeverKind, RegExp][] = [
  ["pronouns", /\b(pronouns?|pronombres?|pronomes?)\b/],
  ["lgbtq", /\blgbt/],
  ["veteran", /\b(veterans?|veteranos?)\b/],
  ["disability", /(disabilit|discapacidad|deficiencia|accommodation|acomodacion|ajustes? razonables?)/],
  ["race_ethnicity", /\b(race|ethnic\w*|raza|etnia|hispanic|latino|latina|raca|etnicidade)\b/],
  ["gender", /\b(gender|genero|sexo|identidade de genero)\b/],
  ["work_authorization", /(authori[sz]ed to work|work authori[sz]ation|legally authori[sz]ed|right to work|eligible to work|sponsor|\bvisa\b|immigration|inmigracion|patrocin|autorizad[oa]s? (para )?trabaj|permiso de trabajo|autorizacao de trabalho|\bcitizen|permanent resident|ciudadan|residente permanente)/],
  ["salary", /(salary|salario|sueldo|compensation|compensacion|remuneracion|pretension|expectativa salarial|\bcurrency\b|\bmoneda\b)/],
  ["notice_period", /(notice period|periodo de aviso|aviso previo|preaviso)/],
  ["consent", /(\bconsent|consiento|consentimiento|\bi agree\b|\bacepto\b|autorizo|privacy|privacidad|terms and conditions|terminos y condiciones|\bgdpr\b|data processing|contact me about)/],
]
const GENDER_OPTIONS = /\b(man|woman|male|female|non binary|hombre|mujer|masculino|femenino)\b/

function detectNever(label: string, options: string[]): NeverKind | null {
  const blob = [label, ...options].join(" ")
  for (const [kind, re] of NEVER_RULES) if (re.test(blob)) return kind
  if (options.filter((o) => GENDER_OPTIONS.test(o)).length >= 2) return "gender"
  return null
}

// --- 4. Diccionario de etiquetas (texto normalizado, igualdad exacta o patrón corto) ---
const LABELS: [FillKind, RegExp][] = [
  ["first_name", /^(first name|given name|nombres?|primer nombre|primeiro nome)$/],
  ["last_name", /^(last name|family name|surname|apellidos?|sobrenome|ultimo nome)$/],
  ["full_name", /^(full name|legal name|name|your name|nombre completo|nombre y apellidos?|nombres y apellidos|tu nombre|nome completo|nome)$/],
  ["email", /^(email|e mail|email address|correo|correo electronico|direccion de correo electronico|e mail address)$/],
  ["phone", /^(phone|phone number|telephone|mobile|mobile phone|cell|cell phone|telefono|celular|movil|numero de telefono|numero de celular|telefone)$/],
  ["city", /^(city|town|ciudad|ciudad de residencia|cidade|location city)$/],
  ["country", /^(country|pais|pais de residencia|country of residence|what country are you based in|what is your current country of residence|in which country do you live)$/],
  ["location", /^((what is your |current )?location|ubicacion|ubicacion actual|localizacion|localizacao|where are you based|city and country|ciudad y pais)$/],
  ["linkedin", /^linkedin( profile| url)?$/],
  ["github", /^github( profile| url)?$/],
  ["twitter", /^(twitter|x|twitter url|x url)$/],
  ["website", /^(website|web site|sitio web|pagina web|portfolio|portfolio url|portafolio|personal website|other website|other websites|your website)$/],
  ["current_company", /^(current company|current employer|empresa actual|empresa|company|employer|(please provide )?the name of your current (or most recent )?(company|employer))$/],
]

const AUTOCOMPLETE: Record<string, FillKind> = {
  "given-name": "first_name",
  "family-name": "last_name",
  name: "full_name",
  email: "email",
  tel: "phone",
  "tel-national": "phone",
  country: "country",
  "country-name": "country",
  "address-level2": "city",
  organization: "current_company",
}

// Nombres/ids de campo conocidos. `urls[LinkedIn]` (Lever) → «urls linkedin».
const NAME_TOKENS: [RegExp, FillKind][] = [
  [/^(first name|given name|fname|firstname)$/, "first_name"],
  [/^(last name|family name|surname|lname|lastname)$/, "last_name"],
  [/^(systemfield )?name$/, "full_name"],
  [/^(systemfield )?email$/, "email"],
  [/^(phone|telephone|mobile)$/, "phone"],
  [/^country$/, "country"],
  [/^org$/, "current_company"],
  [/^urls linkedin$/, "linkedin"],
  [/^urls github$/, "github"],
  [/^urls twitter$/, "twitter"],
  [/^urls (portfolio|other)$/, "website"],
]

/** Un `select` con una lista de países es un campo de país aunque su etiqueta diga «location». */
const looksLikeCountryList = (options: string[]) => {
  const n = options.map(norm)
  return n.length >= 20 && (n.includes("afghanistan") || n.includes("colombia") || n.includes("united states"))
}

function detectFile(f: RawField): Detection {
  const t = norm(`${f.id} ${f.name} ${f.label}`)
  if (/\b(cover|carta)\b/.test(t)) return { kind: "cover_letter_file", score: 0.9, via: "archivo: carta" }
  if (/\b(resume|cv|curriculum|hoja de vida)\b/.test(t)) return { kind: "resume_file", score: 0.9, via: "archivo: currículum" }
  return { kind: "other", score: 0, via: "archivo sin pista" }
}

export function detect(f: RawField): Detection {
  const label = norm(f.label)
  const never = detectNever(label, f.options)
  if (never) return { kind: never, score: 1, via: "sensible" }

  if (f.type === "file") return detectFile(f)
  if (f.group || f.type === "radio" || f.type === "checkbox" || f.tag === "textarea") return { kind: "other", score: 0, via: "no es dato del perfil" }
  if (label === "search" || label === "buscar") return { kind: "other", score: 0, via: "control interno" }

  const found: { kind: FillKind; score: number; via: string }[] = []

  const ac = f.autocomplete.split(/\s+/).pop() ?? ""
  if (AUTOCOMPLETE[ac]) found.push({ kind: AUTOCOMPLETE[ac], score: 1, via: "autocomplete" })

  if (f.type === "email") found.push({ kind: "email", score: 0.95, via: "type=email" })
  if (f.type === "tel") found.push({ kind: "phone", score: 0.95, via: "type=tel" })

  const nameTok = norm(f.name || f.id)
  const byName = NAME_TOKENS.find(([re]) => re.test(nameTok))
  if (byName) found.push({ kind: byName[1], score: 0.85, via: "name/id" })

  const byLabel = LABELS.find(([, re]) => re.test(label))
  const startsCurrentLocation = label.startsWith("current location")
  if (byLabel) found.push({ kind: byLabel[0], score: 0.9, via: "etiqueta" })
  else if (startsCurrentLocation) found.push({ kind: "location", score: 0.9, via: "etiqueta" })

  if (!found.length) {
    const ph = LABELS.find(([, re]) => re.test(norm(f.placeholder)))
    if (ph) found.push({ kind: ph[0], score: 0.6, via: "placeholder" })
  }
  if (!found.length) return { kind: "other", score: 0, via: "sin señal" }

  // Señales que se contradicen → no se llena.
  const kinds = new Set(found.map((x) => x.kind))
  if (kinds.size > 1) return { kind: "other", score: 0, via: `conflicto: ${[...kinds].join(" / ")}` }

  const best = found.reduce((a, b) => (b.score > a.score ? b : a))
  // Una señal fuerte y otra que la confirma suben la confianza; una sola de nombre/etiqueta queda como está.
  const score = found.length > 1 ? Math.min(1, best.score + 0.05) : best.score
  let kind = best.kind
  if (kind === "location" && looksLikeCountryList(f.options)) kind = "country"
  return { kind, score, via: found.map((x) => x.via).join(" + ") }
}
