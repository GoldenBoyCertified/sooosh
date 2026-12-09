/**
 * Correcciones recordadas (etapa 2 del plan): si la persona CAMBIA un valor o VACÍA un campo, la extensión lo recuerda, por sitio y por etiqueta normalizada,
 * y la próxima vez eso pesa más que el diccionario. Se guarda solo en el almacenamiento de la extensión (lo borra «Desconectar y borrar»).
 *  - «Vaciar» → `skip`: en este sitio, este campo no se llena.
 *  - «Editar» → `value`: en este sitio, este campo lleva este valor.
 * Funciones puras (el almacenamiento real vive en el servicio de fondo).
 */
import { FILL_KINDS } from "./detect"
import { norm } from "./dictionary"
import type { RawField } from "./fields"
import type { PlannedField } from "./plan"

export type Correction = { skip?: boolean; value?: string; at: number }
export type Corrections = Record<string, Correction>
export const MAX_CORRECTIONS = 500

export const labelKey = (label: string) => norm(label).slice(0, 80)
export const correctionKey = (host: string, label: string) => `${host.toLowerCase().slice(0, 120)}|${labelKey(label)}`

/** Lo que llega del almacenamiento o de un mensaje se reduce a entradas válidas. */
export function sanitizeCorrections(raw: unknown): Corrections {
  const out: Corrections = {}
  if (!raw || typeof raw !== "object") return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k.length > 220 || !v || typeof v !== "object") continue
    const c = v as Record<string, unknown>
    const entry: Correction = { at: typeof c.at === "number" ? c.at : 0 }
    if (c.skip === true) entry.skip = true
    if (typeof c.value === "string" && c.value.length > 0 && c.value.length <= 300) entry.value = c.value
    if (!entry.skip && entry.value === undefined) continue
    out[k] = entry
  }
  return out
}

/** Agrega o cambia una corrección. Una nueva reemplaza a la anterior (vaciar anula el valor; un valor anula el vaciar). Con más de `MAX_CORRECTIONS`, caen las más viejas. */
export function rememberCorrection(corrections: Corrections, key: string, patch: { skip?: boolean; value?: string }, now = Date.now()): Corrections {
  const next: Corrections = { ...corrections }
  if (patch.skip) next[key] = { skip: true, at: now }
  else if (patch.value !== undefined && patch.value.length > 0 && patch.value.length <= 300) next[key] = { value: patch.value, at: now }
  else return corrections
  const keys = Object.keys(next)
  if (keys.length > MAX_CORRECTIONS) {
    keys.sort((a, b) => next[a].at - next[b].at).slice(0, keys.length - MAX_CORRECTIONS).forEach((k) => delete next[k])
  }
  return next
}

/** Aplica lo recordado al plan: un campo vaciado antes pasa a «otro» y uno corregido antes lleva el valor corregido y sale confirmado. Lo sensible, lo bloqueado y lo que ya traía valor no se tocan. */
export function applyCorrections(plan: PlannedField[], fields: RawField[], corrections: Corrections, host: string): PlannedField[] {
  return plan.map((p, i) => {
    const c = corrections[correctionKey(host, fields[i].label)]
    if (!c || !FILL_KINDS.has(p.kind)) return p
    if (["bloqueado", "ya_tenia_valor"].includes(p.state)) return p
    if (c.skip) return { ...p, state: "otro", value: undefined, reason: "Pediste que aquí no se llene." }
    // Lo escribió la persona: no hay nada que revisar, sale ya confirmado.
    if (c.value !== undefined) return { ...p, state: "seguro", value: c.value, confirmed: true, reason: "Usé el valor que corregiste aquí antes." }
    return p
  })
}
