/**
 * De dónde sale cada valor: convierte el CV del perfil («Your resume») en los valores que se pueden llenar. Funciones puras, sin DOM ni red.
 * Reglas (Principio 1: nunca inventar; lo que se DEDUCE queda marcado `derived` y el panel lo muestra como «Revisa»):
 *  - Nombre y apellido salen de partir `fullName`. Con dos palabras es claro; con tres o más es ambiguo (¿«Juan Carlos Buitrago» o «Juan Buitrago Pérez»?) → derivado.
 *  - Teléfono SOLO en formato internacional (medido en Bold: `3000000000` → `+30 00000000`, país Grecia). Sin `+`, el prefijo se deduce del país del perfil
 *    solo si el número tiene la forma de ese país; si no, no hay valor y se dice por qué.
 *  - Ciudad y país salen del texto libre de ubicación («Bogotá, Colombia»).
 */
import type { CV } from "../../lib/schemas/cv"
import type { FillKind } from "./detect"
import { norm } from "./dictionary"
import type { EnglishLevel } from "./english"
import type { SalaryExpectation } from "./salary"

export type ProfileValue = {
  value: string
  /** Para github, linkedin y twitter: el nombre de usuario, por si el campo no pide el enlace entero. */
  handle?: string
  /** Se dedujo, no estaba escrito tal cual en el perfil: el panel lo marca «Revisa». */
  derived?: boolean
  note?: string
}
export type ProfileValues = Partial<Record<FillKind, ProfileValue>> & {
  /** Por qué falta un dato que sí existe en el perfil pero no se puede usar (p. ej. un teléfono sin prefijo). */
  problems?: Partial<Record<FillKind, string>>
  /** La expectativa salarial: solo existe si la persona la definió Y activó que el widget la llene (Ajustes). Se guarda aparte del CV. */
  salary?: SalaryExpectation
  /** El nivel de inglés que la persona declaró en Ajustes (opcional). Nunca se deduce del CV. */
  english?: EnglishLevel
}

// ---------------------------------------------------------------- países
export type Country = { key: string; names: string[]; cc: string; mobile?: RegExp }
/** Nombres en español, inglés y portugués, para reconocer el país del perfil y elegir la opción correcta de un desplegable. `mobile`: forma del número nacional. */
export const COUNTRIES: Country[] = [
  { key: "colombia", names: ["colombia"], cc: "57", mobile: /^(3\d{9}|60\d{8})$/ },
  { key: "mexico", names: ["mexico", "mx"], cc: "52", mobile: /^\d{10}$/ },
  { key: "peru", names: ["peru", "pe"], cc: "51", mobile: /^9\d{8}$/ },
  { key: "chile", names: ["chile", "cl"], cc: "56", mobile: /^9\d{8}$/ },
  { key: "argentina", names: ["argentina", "ar"], cc: "54" },
  { key: "brasil", names: ["brasil", "brazil", "br"], cc: "55", mobile: /^\d{10,11}$/ },
  { key: "ecuador", names: ["ecuador", "ec"], cc: "593", mobile: /^9\d{8}$/ },
  { key: "uruguay", names: ["uruguay", "uy"], cc: "598" },
  { key: "paraguay", names: ["paraguay", "py"], cc: "595" },
  { key: "bolivia", names: ["bolivia", "bo"], cc: "591" },
  { key: "venezuela", names: ["venezuela", "ve"], cc: "58" },
  { key: "costa rica", names: ["costa rica", "cr"], cc: "506" },
  { key: "panama", names: ["panama", "pa"], cc: "507" },
  { key: "guatemala", names: ["guatemala", "gt"], cc: "502" },
  { key: "republica dominicana", names: ["republica dominicana", "dominican republic", "rd"], cc: "1" },
  { key: "espana", names: ["espana", "spain", "es"], cc: "34", mobile: /^[6-9]\d{8}$/ },
  { key: "portugal", names: ["portugal", "pt"], cc: "351" },
  { key: "estados unidos", names: ["estados unidos", "united states", "united states of america", "usa", "eeuu", "ee uu", "us"], cc: "1", mobile: /^\d{10}$/ },
  { key: "canada", names: ["canada", "ca"], cc: "1" },
  { key: "reino unido", names: ["reino unido", "united kingdom", "uk", "gran bretana", "great britain"], cc: "44" },
  { key: "alemania", names: ["alemania", "germany", "alemanha", "de"], cc: "49" },
  { key: "francia", names: ["francia", "france", "franca", "fr"], cc: "33" },
  { key: "italia", names: ["italia", "italy", "it"], cc: "39" },
  { key: "paises bajos", names: ["paises bajos", "netherlands", "holanda", "holland", "paises baixos"], cc: "31" },
]

const byName = new Map<string, Country>()
for (const c of COUNTRIES) for (const n of c.names) byName.set(n, c)

export const findCountry = (text: string): Country | undefined => byName.get(norm(text))

/** De la lista de opciones de un desplegable, la que corresponde al país (en cualquier idioma, con o sin prefijo: «Colombia +57», «🇨🇴 Colombia»). */
export function matchCountryOption(options: string[], country: Country): string | undefined {
  const wanted = new Set(country.names.filter((n) => n.length > 2).concat(country.key))
  for (const o of options) {
    const n = norm(o.replace(/[^\p{L}\p{N}\s]/gu, " "))
    const words = n.split(" ").filter((w) => !/^\d+$/.test(w))
    const clean = words.join(" ")
    if (wanted.has(clean)) return o
    for (const w of wanted) if (clean.startsWith(w + " ") || clean.endsWith(" " + w)) return o
  }
  return undefined
}

// ---------------------------------------------------------------- nombre
const PARTICLES = new Set(["de", "del", "la", "las", "los", "da", "das", "do", "dos", "di", "van", "von", "der", "y", "e"])

/** Agrupa «de la Cruz» con la palabra que sigue: «Ana de la Cruz» son dos unidades, no cuatro. */
function nameUnits(full: string): string[] {
  const words = full.trim().split(/\s+/).filter(Boolean)
  const units: string[] = []
  let pending = ""
  for (const w of words) {
    if (PARTICLES.has(w.toLowerCase()) && units.length > 0) {
      pending += (pending ? " " : "") + w
      continue
    }
    units.push((pending ? pending + " " : "") + w)
    pending = ""
  }
  if (pending && units.length) units[units.length - 1] += " " + pending
  return units
}

export function splitName(full: string): { first: string; last: string; derived: boolean } {
  const u = nameUnits(full)
  if (u.length === 0) return { first: "", last: "", derived: false }
  if (u.length === 1) return { first: u[0], last: "", derived: false }
  if (u.length === 2) return { first: u[0], last: u[1], derived: false }
  const half = u.length === 3 ? 1 : Math.floor(u.length / 2)
  return { first: u.slice(0, half).join(" "), last: u.slice(half).join(" "), derived: true }
}

// ---------------------------------------------------------------- teléfono
export function normalizePhone(raw: string, countryKey?: string): { value?: string; derived?: boolean; note?: string } {
  const trimmed = raw.trim()
  if (!trimmed) return {}
  const digits = trimmed.replace(/\D/g, "")
  if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
    const d = trimmed.startsWith("00") ? digits.slice(2) : digits
    return d.length >= 8 && d.length <= 15 ? { value: "+" + d } : { note: "el teléfono del perfil no tiene un formato válido" }
  }
  const c = countryKey ? COUNTRIES.find((x) => x.key === countryKey) : undefined
  if (c?.mobile && c.mobile.test(digits)) return { value: `+${c.cc}${digits}`, derived: true, note: `prefijo +${c.cc} deducido del país del perfil` }
  return { note: "el teléfono del perfil no tiene prefijo internacional (+57…) y no se pudo deducir; agrégalo en «Your resume»" }
}

/** Parte un teléfono internacional («+573001234567») en prefijo y número nacional, con los prefijos conocidos (el más largo primero). */
export function splitPhone(intl: string): { cc: string; national: string } | undefined {
  const digits = intl.replace(/\D/g, "")
  if (!intl.trim().startsWith("+") || digits.length < 8) return undefined
  const codes = [...new Set(COUNTRIES.map((c) => c.cc))].sort((a, b) => b.length - a.length)
  const cc = codes.find((c) => digits.startsWith(c))
  return cc ? { cc, national: digits.slice(cc.length) } : undefined
}

// ---------------------------------------------------------------- ubicación y enlaces
export function parseLocation(loc: string): { city?: string; country?: Country } {
  const parts = loc.split(",").map((p) => p.trim()).filter(Boolean)
  if (!parts.length) return {}
  const country = findCountry(parts[parts.length - 1])
  if (parts.length === 1) return country ? { country } : { city: parts[0] }
  return { city: parts[0], country }
}

const withScheme = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`)

function classifyLink(url: string): { kind: "linkedin" | "github" | "twitter" | "website"; handle?: string } {
  let host = ""
  let path: string[] = []
  try {
    const u = new URL(withScheme(url.trim()))
    host = u.hostname.replace(/^www\./, "").toLowerCase()
    path = u.pathname.split("/").filter(Boolean)
  } catch {
    return { kind: "website" }
  }
  if (host.endsWith("linkedin.com")) return { kind: "linkedin", handle: path[0] === "in" || path[0] === "company" ? path[1] : path[0] }
  if (host === "github.com") return { kind: "github", handle: path[0] }
  if (host === "twitter.com" || host === "x.com") return { kind: "twitter", handle: path[0] }
  return { kind: "website" }
}

const PRESENT = /^(actual|actualidad|presente|present|current|now|atual|hoy|hasta la fecha|ongoing)$/i

// ---------------------------------------------------------------- todo junto
export function buildValues(cv: CV, opts: { hasCv?: boolean } = {}): ProfileValues {
  const h = cv.header
  const out: ProfileValues = {}
  const problems: NonNullable<ProfileValues["problems"]> = {}

  if (h.fullName?.trim()) {
    out.full_name = { value: h.fullName.trim() }
    const s = splitName(h.fullName)
    if (s.first) out.first_name = { value: s.first, derived: s.derived, note: s.derived ? "el nombre se partió por una regla; revisa dónde termina el nombre y empiezan los apellidos" : undefined }
    if (s.last) out.last_name = { value: s.last, derived: s.derived, note: s.derived ? "el nombre se partió por una regla; revisa dónde termina el nombre y empiezan los apellidos" : undefined }
  }
  if (h.email?.trim()) out.email = { value: h.email.trim() }

  const loc = h.location?.trim() ? parseLocation(h.location) : {}
  if (h.location?.trim()) out.location = { value: h.location.trim() }
  if (loc.city) out.city = { value: loc.city, derived: true, note: "la ciudad sale del texto de ubicación del perfil" }
  if (loc.country) out.country = { value: loc.country.key === "espana" ? "España" : capitalize(loc.country.key), derived: true, note: "el país sale del texto de ubicación del perfil" }

  if (h.phone?.trim()) {
    const p = normalizePhone(h.phone, loc.country?.key)
    if (p.value) out.phone = { value: p.value, derived: p.derived, note: p.note }
    else if (p.note) problems.phone = p.note
  }

  for (const l of h.links ?? []) {
    if (!l.url?.trim()) continue
    const c = classifyLink(l.url)
    if (out[c.kind]) continue // el primero de cada tipo
    out[c.kind] = { value: withScheme(l.url.trim()), handle: c.handle || undefined }
  }

  const job = cv.experience?.[0]
  if (job) {
    const current = !job.endDate || PRESENT.test(job.endDate.trim())
    const note = current ? undefined : "es el empleo más reciente del CV, que ya terminó"
    if (job.company?.trim()) out.current_company = { value: job.company.trim(), derived: !current, note }
    if (job.role?.trim()) out.current_title = { value: job.role.trim(), derived: !current, note }
  }

  if (opts.hasCv) out.resume_file = { value: "cv.pdf" }
  if (Object.keys(problems).length) out.problems = problems
  return out
}

function capitalize(s: string) {
  return s.replace(/\b\p{L}/gu, (c) => c.toUpperCase())
}

/**
 * El perfil de GitHub que la persona escribe en Ajustes: acepta el usuario («juan»), «@juan», «github.com/juan» o el enlace entero. Devuelve el enlace canónico y el usuario,
 * o `null` si no parece un usuario de GitHub (1 a 39 letras, números o guiones, sin empezar ni terminar en guion).
 */
export function normalizeGithub(raw: unknown): { url: string; handle: string } | null {
  if (typeof raw !== "string") return null
  let t = raw.trim().replace(/^@/, "")
  if (!t) return null
  if (/github\.com/i.test(t)) {
    try {
      const u = new URL(withScheme(t))
      if (u.hostname.replace(/^www\./, "").toLowerCase() !== "github.com") return null
      t = u.pathname.split("/").filter(Boolean)[0] ?? ""
    } catch {
      return null
    }
  }
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(t) ? { url: `https://github.com/${t}`, handle: t } : null
}
