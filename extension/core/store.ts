/**
 * Lo que la extensión guarda del perfil. La app (con la sesión de la persona) envía los datos con «Conectar»; la extensión NUNCA lee la cuenta.
 * `sanitizeValues` y `sanitizeCv` son la frontera de seguridad: lo que llega del mensaje se reduce a tipos llenables, textos cortos y archivos acotados.
 * Lo sensible no se guarda aunque la app lo envíe (Principio 5): la extensión no puede llenar lo que nunca recibió. Funciones puras, con pruebas.
 */
import { FILL_KINDS, type FillKind } from "./detect"
import { isEnglishLevel, type EnglishLevel } from "./english"
import { normalizeGithub, type ProfileValue, type ProfileValues } from "./profile"
import { sanitizeSalary, type SalaryExpectation } from "./salary"

/** Tope provisional del CV que se guarda en la extensión. El tamaño que aguantan Chrome y Safari al pasarlo se mide en la Fase 4. */
export const MAX_CV_BYTES = 3 * 1024 * 1024
export type StoredCv = { name: string; mime: string; base64: string }
/** Preferencias de la persona (se definen en Ajustes de la app, Fase 4; llegan con «Conectar»). Todo apagado por defecto. */
export type Prefs = { showSend: boolean; autoAccept: boolean; englishLevel?: EnglishLevel; /** Enlace canónico del perfil de GitHub que la persona escribió en Ajustes (si «Your resume» no trae uno). */ github?: string }
export const DEFAULT_PREFS: Prefs = { showSend: false, autoAccept: false }
/** `salary` va APARTE de los datos del CV: solo llega si la persona lo activó, y «Desconectar y borrar» lo elimina con todo lo demás. */
export type Stored = { values: ProfileValues; cv?: StoredCv; prefs: Prefs; salary?: SalaryExpectation; connectedAt: string }

export function sanitizePrefs(raw: unknown): Prefs {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  return { showSend: r.showSend === true, autoAccept: r.autoAccept === true, ...(isEnglishLevel(r.englishLevel) ? { englishLevel: r.englishLevel } : {}), ...(normalizeGithub(r.github) ? { github: normalizeGithub(r.github)!.url } : {}) }
}

const VALUE_KINDS = [...FILL_KINDS].filter((k) => k !== "resume_file" && k !== "cover_letter_file") as FillKind[]
const CV_MIMES = new Set(["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"])

const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined
  const t = v.trim()
  return t.length > 0 && t.length <= max ? t : undefined
}

export function sanitizeCv(raw: unknown): StoredCv | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const r = raw as Record<string, unknown>
  const name = text(r.name, 120)
  const mime = typeof r.mime === "string" && CV_MIMES.has(r.mime) ? r.mime : undefined
  const base64 = typeof r.base64 === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(r.base64) ? r.base64 : undefined
  if (!name || !mime || !base64) return undefined
  if (Math.floor((base64.length * 3) / 4) > MAX_CV_BYTES) return undefined
  return { name, mime, base64 }
}

export function sanitizeValues(raw: unknown, cv?: StoredCv): ProfileValues {
  const out: ProfileValues = {}
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  for (const kind of VALUE_KINDS) {
    const e = src[kind]
    if (!e || typeof e !== "object") continue
    const r = e as Record<string, unknown>
    const value = text(r.value, 300)
    if (!value) continue
    const entry: ProfileValue = { value }
    const handle = text(r.handle, 120)
    if (handle) entry.handle = handle
    if (r.derived === true) entry.derived = true
    const note = text(r.note, 200)
    if (note) entry.note = note
    out[kind] = entry
  }
  const problems: NonNullable<ProfileValues["problems"]> = {}
  const rawProblems = src.problems && typeof src.problems === "object" ? (src.problems as Record<string, unknown>) : {}
  for (const kind of VALUE_KINDS) {
    const p = text(rawProblems[kind], 200)
    if (p) problems[kind] = p
  }
  if (Object.keys(problems).length) out.problems = problems
  if (cv) out.resume_file = { value: cv.name }
  return out
}

/** Convierte un mensaje de «Conectar» en lo que se guarda, o `null` si no trae nada utilizable. */
export function buildStored(message: { values?: unknown; cv?: unknown; prefs?: unknown; salary?: unknown }, now = new Date()): Stored | null {
  const cv = sanitizeCv(message.cv)
  const values = sanitizeValues(message.values, cv)
  if (Object.keys(values).filter((k) => k !== "problems").length === 0) return null
  const salary = sanitizeSalary(message.salary)
  return { values, cv, prefs: sanitizePrefs(message.prefs), ...(salary ? { salary } : {}), connectedAt: now.toISOString() }
}
