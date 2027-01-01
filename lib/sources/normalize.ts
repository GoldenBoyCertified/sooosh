import { extractDescription } from "@/lib/offer/description"
import { skillsIn } from "@/lib/analysis/offer-profile"
import { detectLanguage } from "@/lib/cv/diagnosis"
import { detectApply } from "@/lib/jobs/apply"
import { looksPortuguese } from "@/lib/jobs/portuguese"
import { classifyRole } from "@/lib/jobs/classify"
import { detectEmploymentType, detectRemoteScope, detectWorkMode, type JobDraft, type WorkMode } from "@/lib/jobs/draft"
import { countryFromName, detectGeo, regionsFor, SERVED_CODES } from "@/lib/jobs/geo"
import { detectSalary } from "@/lib/jobs/salary"
import { normalizeSourceUrl } from "@/lib/jobs/url"
import { fold } from "@/lib/keywords/normalize"
import { offerSchema } from "@/lib/schemas/offer"
import { refineTitle, seniorityIn } from "@/lib/jobs/title"
import { splitSections, yearsInText } from "./sections"
import type { ExternalJob } from "./types"

const SENIORITY: [RegExp, string][] = [
  [/\b(intern|pasante|practicante|trainee|becario)\b/i, "practicante"],
  [/\b(junior|jr\.?|entry[- ]level|trainee)\b/i, "junior"],
  [/\b(semi[- ]?senior|ssr\.?|mid[- ]level|intermedio)\b/i, "semi-senior"],
  [/\b(staff|principal|lead|l[ií]der|head of|team lead|tech lead)\b/i, "lead"],
  [/\b(director|vp|vice ?president|gerente general|c[- ]?level|cto|cfo|ceo|coo)\b/i, "directivo"],
  [/\b(senior|sr\.?|sr\b)\b/i, "senior"],
]

/**
 * Clave para reconocer la MISMA oferta publicada en dos fuentes (título, empresa y país sin tildes, mayúsculas ni signos).
 * «+» y «#» se escriben como palabras ANTES de quitar los signos: si no, «C++», «C#» y «C» (tres puestos distintos) darían la misma clave y la
 * segunda oferta se omitiría por «duplicada» (`ingest` descarta lo que otra fuente ya tiene con esa clave). Incidente 28-nov-2026; la idea sale de
 * `tools/job_key.py` de ai-job-search-dev/ai-job-search (MIT), que hace lo mismo con «plus» y «sharp». Un `.` o `/` sigue siendo solo separador:
 * «Node.js» y «Node» se distinguen por el «js», y «UX/UI» y «UX UI» son lo mismo.
 */
const spellSymbols = (s: string) => s.replace(/\+/g, "plus").replace(/#/g, "sharp")

export const dedupeKey = (title: string, company: string | undefined, country: string | undefined) =>
  [title, company ?? "", country ?? ""].map((s) => fold(spellSymbols(s)).replace(/[^a-z0-9]+/g, " ").trim()).join("|")

/**
 * Oferta de una fuente → tarjeta, SIN IA. Devuelve null si la oferta no es para Latinoamérica ni remota abierta a la región
 * (el buscador es de Latinoamérica: una oferta de Madrid o de Texas de un tablero global no entra).
 */
/** Lo que traen las fuentes es ajeno: un elemento vacío o larguísimo en una lista, o una cifra de años absurda, no puede tirar la lectura entera (el esquema los rechaza). */
const cleanItems = (list: string[] | undefined): string[] => (list ?? []).map((x) => (typeof x === "string" ? x.trim().slice(0, 300).trim() : "")).filter(Boolean)
const cleanYears = (y: { min?: number; max?: number } | undefined): { min?: number; max?: number } | undefined => {
  if (!y) return undefined
  const ok = (n: number | undefined) => (typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 50 ? n : undefined)
  const out = { min: ok(y.min), max: ok(y.max) }
  return out.min === undefined && out.max === undefined ? undefined : out
}

/**
 * Fecha que trae una fuente → ISO, o `undefined` si no se puede leer. Las fuentes (sobre todo los portales, con JSON-LD de texto libre) mandan «30/12/2026» o «2026-13-45»:
 * una sola así hacía fallar el bloque de 100 ofertas en la base y dejaba la fuente entera en 0 en cada corrida (1-ene-2027).
 */
export function safeIso(v: unknown): string | undefined {
  if (typeof v !== "string" && typeof v !== "number") return undefined
  const d = new Date(v)
  const y = d.getUTCFullYear()
  if (Number.isNaN(d.getTime()) || y < 1990 || y > 2100) return undefined
  // Una fecha sin hora («2026-11-19») se conserva tal cual, si es un día que existe.
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return d.toISOString().startsWith(v) ? v : undefined
  return d.toISOString()
}

/** Por qué `externalToDraft` devolvió null (para el embudo): sin cargo, en portugués o fuera de la región atendida. */
export function whyDiscarded(e: ExternalJob): "sin-titulo" | "portugues" | "region" {
  if (typeof e.title !== "string" || !e.title.trim()) return "sin-titulo"
  const text = e.description.split("\n").map((l) => l.trim()).filter(Boolean).join("\n")
  return looksPortuguese(`${e.title}\n${text}`) ? "portugues" : "region"
}

export function externalToDraft(e: ExternalJob): { draft: JobDraft; dedupe: string; text: string } | null {
  // Sin cargo no hay tarjeta (el esquema lo rechazaría con un error): se descarta aquí, sin ruido. Lo encontró la prueba de fuerza de la ingesta (30-dic-2026).
  if (typeof e.title !== "string" || !e.title.trim()) return null
  // `description` ya es texto plano con las listas como «• elemento» (los adaptadores convierten su HTML con `htmlToLines`).
  const plainLines = e.description.split("\n").map((l) => l.trim()).filter(Boolean)
  const text = plainLines.map((l) => l.replace(/^• /, "- ")).join("\n")
  // Ofertas en portugués: no se importan (decisión de Juan, 29-nov-2026).
  if (looksPortuguese(`${e.title}\n${text}`)) return null
  const sections = e.structured?.requirements || e.structured?.responsibilities || e.structured?.niceToHave ? { requirements: [], responsibilities: [], niceToHave: [], ...e.structured } : splitSections(plainLines)

  const titleMode = refineTitle(e.title).workMode
  // ── geografía
  // Los países que la fuente declara (campo de países y de ubicación) mandan sobre lo que mencione el cuerpo del texto
  // («con presencia en México y Perú» no abre una oferta de Bogotá a esos países).
  const named = (e.countries ?? []).map((c) => countryFromName(c)).filter((c): c is string => !!c)
  const fromLocation = e.locationText ? detectGeo(e.locationText).countries : []
  // Si la fuente declara el país, ese manda: «Marchamalo, Guadalajara, ES» es España, no México (la ciudad de México también se llama Guadalajara).
  const structured = named.length ? [...new Set(named)] : [...new Set(fromLocation)]
  const geo = detectGeo([e.locationText, e.countries?.join(" "), text.slice(0, 1200)].filter(Boolean).join("\n"))
  const countries = structured.length ? structured : geo.countries
  const workMode: WorkMode | undefined = e.workMode ?? detectWorkMode(`${e.locationText ?? ""}\n${text}`) ?? titleMode
  const isRemote = workMode === "remoto" || (e.remote === true && !workMode)
  const latamRemote = isRemote && (e.assumeRemoteLatam === true || geo.latam)
  const servedCountries = countries.filter((c) => SERVED_CODES.has(c))
  if (servedCountries.length === 0 && !latamRemote) return null
  // Una oferta presencial o híbrida vale en las ciudades que la fuente lista; una remota, en esos países y en LATAM si está abierta a la región.
  const openCountries = servedCountries.slice(0, 4)
  const regions = regionsFor({ countries: openCountries, latam: latamRemote })
  const country = openCountries.length === 1 ? openCountries[0] : undefined

  // ── contenido
  // El título que traen las fuentes a veces es una frase o lleva códigos y requisitos: se deja solo el cargo y lo que sobraba (modalidad, años, nivel) va a su campo.
  const refined = refineTitle(e.title)
  const years = yearsInText(sections.requirements ?? [], plainLines) ?? refined.years
  const taxonomy = skillsIn(text).filter((s) => s.category === "tool" || s.category === "tech").map((s) => s.label)
  const skills = [...new Set([...(e.structured?.skills ?? []), ...taxonomy])].slice(0, 20)
  const lang = e.language ?? (text.length > 80 ? (detectLanguage(text).lang as "es" | "en" | "otro") : "otro")
  const seniority = e.seniority ?? SENIORITY.find(([re]) => re.test(e.title))?.[1] ?? seniorityIn(refined.title)
  const offer = offerSchema.parse({
    title: refined.title.slice(0, 200) || e.title.slice(0, 200),
    company: e.company?.slice(0, 200),
    language: lang === "es" || lang === "en" ? lang : "otro",
    seniority,
    yearsExperience: cleanYears(years),
    requirements: cleanItems(sections.requirements),
    niceToHave: cleanItems(sections.niceToHave),
    responsibilities: cleanItems(sections.responsibilities),
    tools: cleanItems(skills.slice(0, 12)),
  })

  const url = (() => {
    try {
      return normalizeSourceUrl(e.url).url
    } catch {
      return e.url
    }
  })()
  const draft: JobDraft = {
    sourceUrl: url,
    sourceName: e.sourceName,
    title: offer.title,
    company: offer.company,
    locationText: e.locationText ?? (e.countries?.filter((c) => c !== "Remote").join(", ") || undefined),
    country,
    regions,
    workMode,
    remoteScope: isRemote ? detectRemoteScope(text) : undefined,
    employmentType: e.employmentType ?? detectEmploymentType(text),
    seniority: offer.seniority,
    language: offer.language,
    offer,
    skills,
    roleFamily: classifyRole({ title: offer.title, department: e.department, skills }).family,
    apply: detectApply({ sourceUrl: url, applyUrl: e.applyUrl, text }),
    salary: e.salary ?? detectSalary(text) ?? undefined,
    postedAt: safeIso(e.postedAt),
    description: extractDescription(text, offer, { hasTitle: false }),
    validThrough: safeIso(e.validThrough),
  }
  return { draft, dedupe: dedupeKey(offer.title, offer.company, country), text }
}
