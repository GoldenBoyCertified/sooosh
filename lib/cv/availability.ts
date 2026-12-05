import { AVAILABILITY_CONTRACT, AVAILABILITY_MODALITY, AVAILABILITY_SCHEDULE, type CVAvailability } from "@/lib/schemas/cv"
import type { AtsLang } from "@/lib/ats/headings"

/**
 * Sección «Disponibilidad» (Juan, 5-dic-2026). Una sola fuente para: las opciones del formulario (español), las líneas que imprime el CV (en el idioma del documento) y la lectura tolerante de un JSON.
 * Solo se escribe lo que la persona eligió: nada se completa ni se deduce.
 */
type Choice = Record<string, string>

const FIXED = {
  es: {
    labels: { start: "Inicio", mode: "Modalidad", schedule: "Horario", contract: "Contrato", timezone: "Zona horaria", relocation: "Reubicación", travel: "Viajes", workAuth: "Autorización de trabajo", yes: "sí", from: "desde" },
    start: { immediate: "inmediato", two_weeks: "en 2 semanas", one_month: "en 1 mes" } as Choice,
    modality: { remote: "remoto", hybrid: "híbrido", onsite: "presencial" } as Choice,
    schedule: { full_time: "tiempo completo", part_time: "medio tiempo", flexible: "horario flexible" } as Choice,
    contract: { employee: "empleado (contrato directo)", fixed_term: "término fijo", freelance: "freelance / independiente", contractor: "contractor (B2B)", internship: "prácticas" } as Choice,
  },
  en: {
    labels: { start: "Start", mode: "Work mode", schedule: "Schedule", contract: "Contract", timezone: "Time zone", relocation: "Relocation", travel: "Travel", workAuth: "Work authorization", yes: "yes", from: "from" },
    start: { immediate: "immediate", two_weeks: "in 2 weeks", one_month: "in 1 month" } as Choice,
    modality: { remote: "remote", hybrid: "hybrid", onsite: "on-site" } as Choice,
    schedule: { full_time: "full-time", part_time: "part-time", flexible: "flexible hours" } as Choice,
    contract: { employee: "employee", fixed_term: "fixed-term", freelance: "freelance", contractor: "independent contractor (B2B)", internship: "internship" } as Choice,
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
 * Las líneas que imprime el CV, en el idioma del documento y en un orden fijo (no el de los clics): (1) inicio, modalidad y horario; (2) contrato; (3) zona horaria, reubicación, viajes y autorización.
 * Los grupos vacíos no se escriben. `fmtDate` es el formateador de fechas del CV («MM/AAAA»).
 */
export function availabilityLines(a: Partial<CVAvailability> | null | undefined, lang: AtsLang, fmtDate: (d: string) => string = (d) => d): string[] {
  if (!hasAvailability(a) || !a) return []
  const t = FIXED[lang]
  const pick = (keys: readonly string[], chosen: readonly string[] | undefined, map: Choice) => keys.filter((k) => chosen?.includes(k)).map((k) => map[k])
  const start = a.start === "date" ? (clean(a.startDate) ? `${t.labels.from} ${fmtDate(clean(a.startDate))}` : "") : a.start ? t.start[a.start] : ""
  const mode = pick(AVAILABILITY_MODALITY, a.modality, t.modality)
  const schedule = pick(AVAILABILITY_SCHEDULE, a.schedule, t.schedule)
  const contract = pick(AVAILABILITY_CONTRACT, a.contract, t.contract)
  const item = (label: string, value: string) => (value ? `${label}: ${value}` : "")
  const join = (...parts: string[]) => parts.filter(Boolean).join(" | ")
  return [
    join(item(t.labels.start, start), item(t.labels.mode, mode.join(", ")), item(t.labels.schedule, schedule.join(", "))),
    item(t.labels.contract, contract.join(", ")),
    join(item(t.labels.timezone, clean(a.timezone)), item(t.labels.relocation, a.relocation ? t.labels.yes : ""), item(t.labels.travel, a.travel ? t.labels.yes : ""), item(t.labels.workAuth, clean(a.workAuth))),
  ].filter(Boolean)
}

/** El texto que el CV imprime en los dos idiomas: la verificación «todo se rastrea al CV» lo da por conocido (sale de las claves que la persona eligió, no de un modelo). */
export const availabilityText = (a: Partial<CVAvailability> | null | undefined, fmtDate?: (d: string) => string): string =>
  [...availabilityLines(a, "es", fmtDate), ...availabilityLines(a, "en", fmtDate)].join("\n")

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

