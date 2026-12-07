/**
 * El PLAN de llenado: para cada campo del formulario, qué se hará y por qué. Es lo que muestra el panel de revisión (etapa 2). Funciones puras, sin DOM.
 * Estados (Principios 1, 2, 5 y 8 del plan):
 *   seguro          señal fuerte y dato del perfil: se llena.
 *   revisa          se llena, pero la persona debe mirarlo (señal débil o dato deducido: nombre partido, teléfono con prefijo deducido…).
 *   sin_dato        el campo es de un tipo que el perfil cubre, pero falta el dato (o no se puede usar: teléfono sin prefijo).
 *   ya_tenia_valor  la página ya lo trae lleno: NUNCA se pisa (medido en Luk).
 *   bloqueado       desactivado o de solo lectura: no se toca.
 *   consentimiento  casilla o pregunta de aceptación: no se marca sola; el panel ofrece «Aceptar» a la persona (decisión de Juan, 7-dic-2026).
 *   sensible        género, raza, salario, permiso de trabajo…: no se llena nunca solo.
 *   otro            no es un dato del perfil (preguntas abiertas, «¿cómo te enteraste?»…).
 */
import { detectAll, FILL_KINDS, NEVER_KINDS, SEGURO, type Detection, type Kind } from "./detect"
import type { RawField } from "./fields"
import { norm } from "./dictionary"
import { findCountry, matchCountryOption, type ProfileValues } from "./profile"

export type FieldState = "seguro" | "revisa" | "sin_dato" | "ya_tenia_valor" | "bloqueado" | "consentimiento" | "sensible" | "otro"

export type PlannedField = {
  key: string
  /** El texto de la pregunta tal como la página la muestra (para una casilla de consentimiento, el texto legal que el panel enseña). */
  label: string
  kind: Kind
  state: FieldState
  required: boolean
  /** Lo que se escribirá o elegirá (solo en `seguro` y `revisa`). */
  value?: string
  /** Qué señales llevaron a esta decisión (para depurar y para el panel). */
  via: string
  /** Frase corta, en español, que explica el estado cuando no es obvio. */
  reason?: string
}

type Resolved = { value?: string; derived?: boolean; note?: string; missing?: string }

function resolveValue(f: RawField, d: Detection, values: ProfileValues): Resolved {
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
      if (v) return { value: v.value, derived: v.derived, note: v.note }
      return { missing: values.problems?.phone ?? "no está en tu perfil" }
    }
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

export function planFill(fields: RawField[], values: ProfileValues, detections: Detection[] = detectAll(fields)): PlannedField[] {
  return fields.map((f, i) => {
    const d = detections[i]
    const base = { key: f.key, label: f.label, kind: d.kind, required: f.required, via: d.via }

    if (d.kind === "consent") return { ...base, state: "consentimiento" as const, reason: "Requiere tu aceptación: la extensión no la marca sola." }
    if (NEVER_KINDS.has(d.kind)) return { ...base, state: "sensible" as const, reason: "Dato sensible: no se llena solo." }
    if (!FILL_KINDS.has(d.kind)) return { ...base, state: "otro" as const }

    if (f.disabled || f.readOnly) return { ...base, state: "bloqueado" as const, reason: "La página no deja cambiar este campo." }
    if (f.hasValue) return { ...base, state: "ya_tenia_valor" as const, reason: "La página ya lo tenía lleno: no se pisa." }

    const r = resolveValue(f, d, values)
    if (r.value === undefined) return { ...base, state: "sin_dato" as const, reason: r.missing }
    const revisa = r.derived || d.score < SEGURO
    const reason = r.derived ? r.note : d.score < SEGURO ? "Señal débil: confirma que es el campo correcto." : undefined
    return { ...base, state: revisa ? ("revisa" as const) : ("seguro" as const), value: r.value, reason }
  })
}

export type PlanSummary = {
  seguro: number
  revisa: number
  sinDato: number
  yaTenia: number
  bloqueado: number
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
    porAceptar: count("consentimiento"),
    faltanObligatorios: plan.filter((p) => p.required && p.state === "sin_dato").map((p) => p.label),
  }
}
