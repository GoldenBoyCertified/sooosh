import { AVAILABILITY_CONTRACT, AVAILABILITY_MODALITY, AVAILABILITY_SCHEDULE, type CVAvailability } from "@/lib/schemas/cv"
import type { AtsLang } from "@/lib/ats/headings"

/**
 * Sección «Disponibilidad» (Juan, 5-dic-2026). Una sola fuente para: las opciones del formulario (español), las líneas que imprime el CV (en el idioma del documento) y la lectura tolerante de un JSON.
 * Solo se escribe lo que la persona eligió: nada se completa ni se deduce. En el CV es UNA frase corrida, como último párrafo del resumen (sin título propio).
 */
type Choice = Record<string, string>

const FIXED = {
  es: {
    start: { immediate: "disponibilidad inmediata", two_weeks: "disponible en 2 semanas", one_month: "disponible en 1 mes" } as Choice,
    from: "disponible desde",
    modality: { remote: "remota", hybrid: "híbrida", onsite: "presencial" } as Choice,
    schedule: { full_time: "a tiempo completo", part_time: "a medio tiempo", flexible: "con horario flexible" } as Choice,
    contract: { employee: "empleado", fixed_term: "empleado a término fijo", freelance: "freelance / independiente", contractor: "contractor (B2B)", internship: "practicante" } as Choice,
    or: "o", and: "y", fromPlace: "desde", atPlace: "en", modeOf: "modalidad", asRole: "como", tz: "zona horaria", relocation: "disponible para reubicación", travel: "disponible para viajar",
  },
  en: {
    start: { immediate: "available immediately", two_weeks: "available in 2 weeks", one_month: "available in 1 month" } as Choice,
    from: "available from",
    modality: { remote: "remote", hybrid: "hybrid", onsite: "on-site" } as Choice,
    schedule: { full_time: "full-time", part_time: "part-time", flexible: "flexible hours" } as Choice,
    contract: { employee: "employee", fixed_term: "fixed-term employee", freelance: "freelancer", contractor: "independent contractor (B2B)", internship: "intern" } as Choice,
    or: "or", and: "and", fromPlace: "from", atPlace: "in", modeOf: "", asRole: "as", tz: "time zone", relocation: "open to relocation", travel: "open to travel",
  },
} as const

/** Opciones del formulario (español, con mayúscula inicial). */
export const AVAILABILITY_UI = {
  start: [
    { value: "none", label: "Sin indicar" },
    { value: "immediate", label: "Inmediata" },
    { value: "two_weeks", label: "En 2 semanas" },
    { value: "one_month", label: "En 1 mes" },
    { value: "date", label: "Desde una fecha" },
  ],
  modality: [
    { value: "remote", label: "Remoto" },
    { value: "hybrid", label: "Híbrido" },
    { value: "onsite", label: "Presencial" },
  ],
  schedule: [
    { value: "full_time", label: "Tiempo completo" },
    { value: "part_time", label: "Medio tiempo" },
    { value: "flexible", label: "Horario flexible" },
  ],
  contract: [
    { value: "employee", label: "Empleado (contrato directo)" },
    { value: "fixed_term", label: "Término fijo" },
    { value: "freelance", label: "Freelance / independiente" },
    { value: "contractor", label: "Contractor (B2B)" },
    { value: "internship", label: "Prácticas" },
  ],
} as const

const clean = (s?: string) => s?.replace(/\s+/g, " ").trim() ?? ""

/** ¿La persona eligió o escribió algo? Una disponibilidad vacía no genera sección. */
export function hasAvailability(a?: Partial<CVAvailability> | null): boolean {
  if (!a) return false
  return !!(a.start || a.modality?.length || a.schedule?.length || a.contract?.length || clean(a.timezone) || a.relocation || a.travel || clean(a.workAuth))
}

/**
 * La disponibilidad en UNA sola frase corrida (Juan, 5-dic-2026), sin asteriscos, solo con lo elegido y en el idioma del documento:
 * «Disponibilidad inmediata, modalidad híbrida desde Bogotá, CO, a tiempo completo y como contractor (B2B).».
 * La ciudad sale del contacto (`location`): no se repite en este formulario. `fmtDate` es el formateador de fechas del CV («MM/AAAA»).
 */
export function availabilityLines(a: Partial<CVAvailability> | null | undefined, lang: AtsLang, fmtDate: (d: string) => string = (d) => d, location?: string): string[] {
  if (!hasAvailability(a) || !a || a.hidden) return []
  const t = FIXED[lang]
  const pick = (keys: readonly string[], chosen: readonly string[] | undefined, map: Choice) => keys.filter((k) => chosen?.includes(k)).map((k) => map[k])
  const list = (xs: string[], word: string) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${word} ${xs[xs.length - 1]}` : (xs[0] ?? ""))
  const start = a.start === "date" ? (clean(a.startDate) ? `${t.from} ${fmtDate(clean(a.startDate))}` : "") : a.start ? t.start[a.start] : ""
  const modes = pick(AVAILABILITY_MODALITY, a.modality, t.modality)
  const place = clean(location)
  const tz = clean(a.timezone)
  const onlyOnsite = a.modality?.length === 1 && a.modality[0] === "onsite"
  const mode = modes.length ? `${t.modeOf ? `${t.modeOf} ` : ""}${list(modes, t.or)}${place ? ` ${onlyOnsite ? t.atPlace : t.fromPlace} ${place}` : ""}${tz ? ` (${tz})` : ""}` : tz ? `${t.tz} ${tz}` : ""
  const contract = pick(AVAILABILITY_CONTRACT, a.contract, t.contract)
  const parts = [start, mode, list(pick(AVAILABILITY_SCHEDULE, a.schedule, t.schedule), t.or), contract.length ? `${t.asRole} ${list(contract, t.or)}` : "", a.relocation ? t.relocation : "", a.travel ? t.travel : "", clean(a.workAuth).replace(/[.\s]+$/, "")].filter(Boolean)
  if (!parts.length) return []
  const sentence = `${list(parts, t.and)}.`
  return [`${sentence[0].toUpperCase()}${sentence.slice(1)}`]
}

/** El texto que el CV imprime en los dos idiomas: la verificación «todo se rastrea al CV» lo da por conocido (sale de las claves que la persona eligió, no de un modelo). */
export const availabilityText = (a: Partial<CVAvailability> | null | undefined, fmtDate?: (d: string) => string, location?: string): string =>
  [...availabilityLines(a, "es", fmtDate, location), ...availabilityLines(a, "en", fmtDate, location)].join("\n")

// ---------- lectura tolerante (Importar JSON) ----------
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
const MATCH: { re: RegExp; value: string }[] = [
  { re: /\b(remot|remote|teletrabajo|wfh|home ?office)/, value: "remote" },
  { re: /\b(hibrid|hybrid)/, value: "hybrid" },
  { re: /\b(presencial|on-?site|in-?office|oficina)/, value: "onsite" },
  { re: /\b(tiempo completo|full[- ]?time|jornada completa)/, value: "full_time" },
  { re: /\b(medio tiempo|part[- ]?time|tiempo parcial)/, value: "part_time" },
  { re: /\b(flexible)/, value: "flexible" },
  { re: /\b(freelance|independiente|autonomo)/, value: "freelance" },
  { re: /\b(contractor|b2b|contratista|prestacion de servicios)/, value: "contractor" },
  { re: /\b(termino fijo|fixed[- ]?term|temporal)/, value: "fixed_term" },
  { re: /\b(practicas|internship|pasantia)/, value: "internship" },
  { re: /\b(empleado|employee|indefinido|planta|contrato directo|permanent)/, value: "employee" },
]
const GROUPS = { modality: AVAILABILITY_MODALITY, schedule: AVAILABILITY_SCHEDULE, contract: AVAILABILITY_CONTRACT } as const
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : typeof v === "string" ? (/^(si|yes|true|verdadero|y)\b/.test(fold(v.trim())) ? true : undefined) : undefined)
const text = (v: unknown, max: number): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined)

/** Lee una disponibilidad de un JSON cualquiera (claves en español o inglés, valores como «Remoto» o «full-time»). Devuelve `undefined` si no hay nada reconocible. */
export function readAvailability(raw: unknown): CVAvailability | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined
  const obj = Object.fromEntries(Object.entries(raw as Record<string, unknown>).map(([k, v]) => [fold(k).replace(/[^a-z]/g, ""), v]))
  const get = (...names: string[]) => names.map((n) => obj[n]).find((v) => v !== undefined && v !== null && v !== "")
  const words = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(words) : typeof v === "string" ? [fold(v)] : [])
  const choose = <K extends keyof typeof GROUPS>(group: K, v: unknown): (typeof GROUPS)[K][number][] => {
    const found = new Set(words(v).flatMap((w) => MATCH.filter((m) => m.re.test(w) && (GROUPS[group] as readonly string[]).includes(m.value)).map((m) => m.value)))
    return GROUPS[group].filter((k) => found.has(k)) as (typeof GROUPS)[K][number][]
  }
  const startRaw = get("start", "inicio", "disponibilidad", "availability", "startdate")
  const startWords = words(startRaw).join(" ")
  const dateMatch = typeof startRaw === "string" ? startRaw.match(/\b(\d{1,2}\/(?:19|20)\d{2}|(?:19|20)\d{2}-\d{2})\b/) : null
  const start: CVAvailability["start"] = dateMatch ? "date" : /\b(inmediat|immediate|ya|now|asap)/.test(startWords) ? "immediate" : /\b(2 semanas|two weeks|2 weeks|15 dias)/.test(startWords) ? "two_weeks" : /\b(1 mes|un mes|one month|30 dias)/.test(startWords) ? "one_month" : undefined
  const a: CVAvailability = {
    start,
    startDate: dateMatch?.[1],
    modality: choose("modality", [get("modality", "modalidad", "workmode"), obj.remote === true || obj.remoto === true ? "remote" : undefined]),
    schedule: choose("schedule", get("schedule", "horario", "jornada", "hours")),
    contract: choose("contract", get("contract", "contrato", "contracttype", "tipodecontrato", "employmenttype")),
    timezone: text(get("timezone", "zonahoraria", "huso", "tz"), 40),
    relocation: bool(get("relocation", "reubicacion", "relocate")),
    travel: bool(get("travel", "viajes", "viajar")),
    workAuth: text(get("workauth", "workauthorization", "autorizaciondetrabajo", "autorizacion", "visa"), 160),
  }
  return hasAvailability(a) ? a : undefined
}

/** Una línea legible para el resumen de lo que trae un JSON importado. */
export const describeAvailability = (a?: Partial<CVAvailability> | null): string => availabilityLines(a, "es").join(" · ")


// ---------- leer la frase de disponibilidad de un CV (la que la app misma escribe) ----------
const READ = {
  es: {
    start: /^(disponibilidad inmediata|disponible en 2 semanas|disponible en 1 mes|disponible desde (\d{2}\/\d{4}))/i,
    mode: /^modalidad ((?:remota|híbrida|presencial)(?:(?:, | o )(?:remota|híbrida|presencial))*)(?: (?:desde|en) (§))?(?: \(([^)]+)\))?/i,
    tz: /^zona horaria (\S+)/i,
    schedule: /^((?:a tiempo completo|a medio tiempo|con horario flexible)(?:(?:, | o )(?:a tiempo completo|a medio tiempo|con horario flexible))*)/i,
    contract: /^como ((?:empleado a término fijo|empleado|freelance \/ independiente|contractor \(B2B\)|practicante)(?:(?:, | o )(?:empleado a término fijo|empleado|freelance \/ independiente|contractor \(B2B\)|practicante))*)/i,
    relocation: /^disponible para reubicación/i,
    travel: /^disponible para viajar/i,
    sep: /^(?:, | y )/,
    items: /, | o /,
  },
  en: {
    start: /^(available immediately|available in 2 weeks|available in 1 month|available from (\d{2}\/\d{4}))/i,
    mode: /^((?:remote|hybrid|on-site)(?:(?:, | or )(?:remote|hybrid|on-site))*)(?: (?:from|in) (§))?(?: \(([^)]+)\))?/i,
    tz: /^time zone (\S+)/i,
    schedule: /^((?:full-time|part-time|flexible hours)(?:(?:, | or )(?:full-time|part-time|flexible hours))*)/i,
    contract: /^as ((?:fixed-term employee|employee|freelancer|independent contractor \(B2B\)|intern)(?:(?:, | or )(?:fixed-term employee|employee|freelancer|independent contractor \(B2B\)|intern))*)/i,
    relocation: /^open to relocation/i,
    travel: /^open to travel/i,
    sep: /^(?:, | and )/,
    items: /, | or /,
  },
} as const

const reverse = (map: Choice): Record<string, string> => Object.fromEntries(Object.entries(map).map(([k, v]) => [fold(v), k]))

function readSentence(sentence: string, lang: AtsLang, location?: string): CVAvailability | null {
  const r = READ[lang]
  const t = FIXED[lang]
  let rest = (location?.trim() ? sentence.split(location.trim()).join("§") : sentence).replace(/\.\s*$/, "").trim()
  const a: CVAvailability = { modality: [], schedule: [], contract: [] }
  let found = 0
  const eat = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(rest)
    if (!m) return null
    rest = rest.slice(m[0].length).replace(r.sep, "")
    found++
    return m
  }
  const keys = (list: string, map: Choice) => list.split(r.items).map((x) => reverse(map)[fold(x)]).filter(Boolean)
  const modeMap: Choice = lang === "es" ? { remote: "remota", hybrid: "híbrida", onsite: "presencial" } : t.modality
  let m = eat(r.start)
  if (m) {
    const key = Object.entries(t.start).find(([, v]) => fold(v) === fold(m![1]))?.[0]
    if (key) a.start = key as CVAvailability["start"]
    else (a.start = "date", (a.startDate = m[2]))
  }
  if ((m = eat(r.mode))) {
    a.modality = keys(m[1], modeMap) as CVAvailability["modality"]
    if (m[3]) a.timezone = m[3]
  } else if ((m = eat(r.tz))) a.timezone = m[1]
  if ((m = eat(r.schedule))) a.schedule = keys(m[1], t.schedule) as CVAvailability["schedule"]
  if ((m = eat(r.contract))) a.contract = keys(m[1], t.contract) as CVAvailability["contract"]
  if (eat(r.relocation)) a.relocation = true
  if (eat(r.travel)) a.travel = true
  if (!found) return null
  if (rest.trim()) a.workAuth = rest.replace(/§/g, location ?? "").trim()
  return a
}

/**
 * Si la ÚLTIMA frase (o el último párrafo) del resumen es la frase de disponibilidad que la propia app escribe, la devuelve como disponibilidad y quita esa frase del resumen
 * (Juan, 5-dic-2026: al volver a subir un CV generado por la app, «Disponibilidad inmediata y modalidad híbrida desde Bogotá, CO.» se leía como parte del resumen).
 * Seguro por construcción: solo se acepta si volver a escribirla con `availabilityLines` da EXACTAMENTE la misma frase; cualquier otro texto del resumen queda como está.
 */
export function takeAvailability(summary: string, location?: string): { rest: string; availability?: CVAvailability } {
  const text = summary.replace(/[ \t]+/g, " ").trim()
  const flat = (s: string) => fold(s.replace(/\s+/g, " ").replace(/\.\s*$/, "")).trim()
  const candidates = [...new Set([text.split(/\n\s*\n/).filter(Boolean).pop() ?? "", text.split(/(?<=[.!?])\s+/).filter(Boolean).pop() ?? ""].map((c) => c.replace(/\s+/g, " ").trim()).filter(Boolean))]
  for (const cand of candidates) {
    for (const lang of ["es", "en"] as const) {
      const a = readSentence(cand, lang, location)
      if (a && hasAvailability(a) && availabilityLines(a, lang, (d) => d, location).some((l) => flat(l) === flat(cand))) {
        const i = text.lastIndexOf(cand.split(" ")[0])
        const rest = i > 0 ? text.slice(0, i).trim() : ""
        return { rest, availability: a }
      }
    }
  }
  return { rest: summary }
}
