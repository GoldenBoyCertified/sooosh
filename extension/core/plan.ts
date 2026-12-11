/**
 * El PLAN de llenado: para cada campo del formulario, qué se hará y por qué. Es lo que muestra el panel de revisión (etapa 2). Funciones puras, sin DOM.
 * Estados (Principios 1, 2, 5 y 8 del plan):
 *   seguro          señal fuerte y dato del perfil: se llena.
 *   revisa          se llena, pero la persona debe mirarlo (señal débil o dato deducido: nombre partido, teléfono con prefijo deducido…).
 *   sin_dato        el campo es de un tipo que el perfil cubre, pero falta el dato (o no se puede usar: teléfono sin prefijo).
 *   ya_tenia_valor  la página ya lo trae lleno: NUNCA se pisa (medido en Luk).
 *   bloqueado       desactivado o de solo lectura: no se toca.
 *   manual          widget personalizado (react-select, autocompletado…) que no registra lo escrito: se deja a la persona hasta que se soporte (Fase 6).
 *   consentimiento  casilla o pregunta de aceptación: no se marca sola; el panel ofrece «Aceptar» a la persona (decisión de Juan, 7-dic-2026).
 *   sensible        género, raza, salario, permiso de trabajo…: no se llena nunca solo.
 *   otro            no es un dato del perfil (preguntas abiertas, «¿cómo te enteraste?»…).
 */
import { detectAll, FILL_KINDS, NEVER_KINDS, SEGURO, type Detection, type Kind } from "./detect"
import type { RawField } from "./fields"
import { norm } from "./dictionary"
import { findCountry, matchCountryOption, splitPhone, type ProfileValues } from "./profile"
import { pickEnglishOption, type EnglishLevel } from "./english"
import { parseSalaryQuestion, resolveSalary, type SalaryExpectation } from "./salary"

export type FieldState = "seguro" | "revisa" | "sin_dato" | "ya_tenia_valor" | "bloqueado" | "manual" | "consentimiento" | "sensible" | "otro"

export type PlannedField = {
  key: string
  /** El texto de la pregunta tal como la página la muestra (para una casilla de consentimiento, el texto legal que el panel enseña). */
  label: string
  kind: Kind
  state: FieldState
  required: boolean
  /** Lo que se escribirá o elegirá (solo en `seguro` y `revisa`). */
  value?: string
  /** Un desplegable personalizado que se llena escribiendo y eligiendo la opción (hoy, solo la moneda de una expectativa salarial ya definida). */
  combo?: boolean
  /** Cómo se elige la opción de un desplegable personalizado: por el texto de `value` (la moneda) o según el nivel de inglés del perfil. */
  pick?: "english"
  /** Qué señales llevaron a esta decisión (para depurar y para el panel). */
  via: string
  /** Frase corta, en español, que explica el estado cuando no es obvio. */
  reason?: string
  /** La persona ya dio por bueno este valor (lo escribió ella en una visita anterior): sale confirmado, sin pasar por «Para revisar». */
  confirmed?: boolean
}

type Resolved = { value?: string; derived?: boolean; note?: string; missing?: string }

/** El teléfono y su selector de prefijo (si el formulario los separa) se deciden JUNTOS: escribir «+573001234567» en el número con el selector en +56 manda un teléfono equivocado. */
type PrefixCtx = { present: boolean; option?: string; derived?: boolean; problem?: string; national?: string }

function prefixContext(fields: RawField[], detections: Detection[], values: ProfileValues): PrefixCtx {
  const idx = detections.findIndex((d) => d.kind === "phone_prefix")
  if (idx < 0) return { present: false }
  if (!values.phone) return { present: true, problem: "no está tu teléfono en el perfil" }
  const split = splitPhone(values.phone.value)
  if (!split) return { present: true, problem: "el teléfono del perfil no tiene un prefijo reconocible" }
  const re = new RegExp(`\\+${split.cc}(?!\\d)`)
  const matches = fields[idx].options.filter((o) => re.test(o))
  if (!matches.length) return { present: true, problem: `el desplegable de prefijos no trae +${split.cc}` }
  return { present: true, option: matches[0], derived: !!values.phone.derived || matches.length > 1, national: split.national }
}

function resolveValue(f: RawField, d: Detection, values: ProfileValues, pc: PrefixCtx): Resolved {
  const kind = d.kind as keyof ProfileValues
  switch (d.kind) {
    case "first_name":
    case "last_name":
    case "full_name":
    case "email":
    case "current_company":
    case "current_title":
    case "website": {
      const v = values[d.kind]
      return v ? { value: v.value, derived: v.derived, note: v.note } : { missing: "no está en tu perfil" }
    }
    case "phone": {
      const v = values.phone
      if (!v) return { missing: values.problems?.phone ?? "no está en tu perfil" }
      if (pc.present) {
        return pc.option && pc.national ? { value: pc.national, derived: v.derived, note: v.note } : { missing: `el formulario separa el prefijo y no pude elegirlo (${pc.problem})` }
      }
      return { value: v.value, derived: v.derived, note: v.note }
    }
    case "phone_prefix":
      return pc.option ? { value: pc.option, derived: pc.derived, note: values.phone?.note } : { missing: pc.problem }
    case "linkedin":
    case "github":
    case "twitter": {
      const v = values[d.kind]
      if (!v) return { missing: "no está en tu perfil" }
      if (d.format === "handle") return v.handle ? { value: v.handle } : { missing: "el campo pide solo el usuario y no se pudo sacar del enlace" }
      return { value: v.value }
    }
    case "city": {
      const v = values.city
      if (!v) return { missing: "no está en tu perfil" }
      if (f.tag === "select") {
        const opt = f.options.find((o) => norm(o) === norm(v.value))
        return opt ? { value: opt, derived: v.derived, note: v.note } : { missing: "el desplegable no trae tu ciudad" }
      }
      return { value: v.value, derived: v.derived, note: v.note }
    }
    case "country": {
      const v = values.country
      if (!v) return { missing: "no está en tu perfil" }
      if (f.tag === "select" && f.options.length) {
        const c = findCountry(v.value)
        const opt = c ? matchCountryOption(f.options, c) : f.options.find((o) => norm(o) === norm(v.value))
        return opt ? { value: opt, derived: v.derived, note: v.note } : { missing: "el desplegable no trae tu país" }
      }
      return { value: v.value, derived: v.derived, note: v.note }
    }
    case "location": {
      const v = values.location
      if (!v) return { missing: "no está en tu perfil" }
      if (f.tag === "select") return { missing: "este desplegable pide una opción exacta" }
      return { value: v.value }
    }
    case "resume_file":
      return values.resume_file ? { value: values.resume_file.value } : { missing: "no hay un CV conectado" }
    case "cover_letter_file":
      return { missing: "no hay una carta guardada" }
    default:
      void kind
      return { missing: "tipo de dato sin valor" }
  }
}

const LINK_KINDS = new Set<Kind>(["website", "linkedin", "github", "twitter"])
/** Un campo que solo trae un prefijo («+57») está, en la práctica, vacío. */
const ONLY_PREFIX = /^\+?\d{1,4}\s*$/

function planSalary(f: RawField, base: { key: string; label: string; kind: Kind; required: boolean; via: string }, salary: SalaryExpectation): PlannedField {
  if (f.disabled || f.readOnly) return { ...base, state: "bloqueado", reason: "La página no deja cambiar este campo." }
  if (f.hasValue && f.value.trim() !== "" && !ONLY_PREFIX.test(f.value)) return { ...base, state: "ya_tenia_valor", reason: "La página ya lo tenía lleno: no se pisa." }
  const q = parseSalaryQuestion(f.label, f.context, f.placeholder)
  const custom = f.custom && f.type !== "file"
  // Un desplegable especial solo se llena si pide la MONEDA (que la persona ya definió); cifras y rangos los escribe ella.
  if (custom && q.shape !== "currency") return { ...base, state: "manual", reason: "Es un desplegable especial de la página: llénalo tú." }
  const r = resolveSalary(q, salary, f.placeholder, f.type === "number")
  if (!r.ok) return { ...base, state: "sin_dato", reason: r.reason }
  return { ...base, state: r.confirmed ? "seguro" : "revisa", value: r.value, reason: r.note, ...(custom ? { combo: true } : {}) }
}

/** Nivel de inglés: se elige la opción que corresponde al nivel declarado en Ajustes, solo si hay UNA clara; siempre queda «Revisa». */
function planEnglish(f: RawField, base: { key: string; label: string; kind: Kind; required: boolean; via: string }, level: EnglishLevel | undefined): PlannedField {
  if (!level) return { ...base, state: "sin_dato", reason: "No definiste tu nivel de inglés: ponlo en Ajustes → Extensión de formularios." }
  if (f.tag === "select") {
    const o = pickEnglishOption(level, f.options)
    return o ? { ...base, state: "revisa", value: o, reason: `Tu nivel es ${level}: revisa que esta opción corresponda.` } : { ...base, state: "sin_dato", reason: `Ninguna opción corresponde con claridad a tu nivel (${level}): elígela tú.` }
  }
  // En un desplegable personalizado las opciones solo se ven al abrirlo: se elige entonces (en la página).
  if (f.custom && f.type !== "file") return { ...base, state: "revisa", value: `Nivel ${level}`, combo: true, pick: "english", reason: `Tu nivel es ${level}: elegiré la opción que corresponda.` }
  return { ...base, state: "sin_dato", reason: "Es un campo de texto libre: escribe tu nivel tú." }
}

export function planFill(fields: RawField[], values: ProfileValues, detections: Detection[] = detectAll(fields)): PlannedField[] {
  const pc = prefixContext(fields, detections, values)
  const usedLinks = new Set<Kind>()
  return fields.map((f, i) => {
    const d = detections[i]
    const base = { key: f.key, label: f.label, kind: d.kind, required: f.required, via: d.via }

    if (d.kind === "consent") return { ...base, state: "consentimiento" as const, reason: "Requiere tu aceptación: la extensión no la marca sola." }
    // Salario: solo se llena si la persona definió su expectativa y activó que el widget la llene; si no, sigue siendo un dato sensible que no se toca.
    if (d.kind === "salary" && values.salary) return planSalary(f, base, values.salary)
    if (NEVER_KINDS.has(d.kind)) return { ...base, state: "sensible" as const, reason: "Dato sensible: no se llena solo." }
    if (!FILL_KINDS.has(d.kind)) return { ...base, state: "otro" as const }

    if (f.disabled || f.readOnly) return { ...base, state: "bloqueado" as const, reason: "La página no deja cambiar este campo." }
    // El selector de prefijo es la excepción al «no pisar»: casi siempre trae uno por defecto (Luk traía +56 para una persona de Colombia) y va ligado al número.
    const isPrefix = d.kind === "phone_prefix"
    const emptyEnough = !f.hasValue || (d.kind === "phone" && ONLY_PREFIX.test(f.value))
    if (!isPrefix && !emptyEnough) return { ...base, state: "ya_tenia_valor" as const, reason: "La página ya lo tenía lleno: no se pisa." }
    if (d.kind === "english_level") return planEnglish(f, base, values.english)
    if (f.custom && f.type !== "file") return { ...base, state: "manual" as const, reason: "Es un desplegable especial de la página: llénalo tú." }

    const r = resolveValue(f, d, values, pc)
    if (r.value === undefined) return { ...base, state: "sin_dato" as const, reason: r.missing }
    if (LINK_KINDS.has(d.kind)) {
      if (usedLinks.has(d.kind)) return { ...base, state: "sin_dato" as const, reason: "Ya usé este enlace en otro campo." }
      usedLinks.add(d.kind)
    }
    const cambiaPrefijo = isPrefix && f.hasValue
    const revisa = r.derived || d.score < SEGURO || cambiaPrefijo
    const reason = cambiaPrefijo ? "Cambié el prefijo que traía la página por el de tu teléfono." : r.derived ? r.note : d.score < SEGURO ? "Señal débil: confirma que es el campo correcto." : undefined
    return { ...base, state: revisa ? ("revisa" as const) : ("seguro" as const), value: r.value, reason }
  })
}

export type PlanSummary = {
  seguro: number
  revisa: number
  sinDato: number
  yaTenia: number
  bloqueado: number
  /** Widgets personalizados que se dejan a la persona. */
  manual: number
  /** Casillas y preguntas de aceptación que esperan a la persona. */
  porAceptar: number
  /** Campos obligatorios de la página que quedan sin llenar y sin remedio automático: lo que «te falta». */
  faltanObligatorios: string[]
}

export function summarize(plan: PlannedField[]): PlanSummary {
  const count = (s: FieldState) => plan.filter((p) => p.state === s).length
  return {
    seguro: count("seguro"),
    revisa: count("revisa"),
    sinDato: count("sin_dato"),
    yaTenia: count("ya_tenia_valor"),
    bloqueado: count("bloqueado"),
    manual: count("manual"),
    porAceptar: count("consentimiento"),
    faltanObligatorios: plan.filter((p) => p.required && p.state === "sin_dato").map((p) => p.label),
  }
}
