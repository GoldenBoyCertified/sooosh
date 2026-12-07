/**
 * El resumen que ve la persona después de llenar: qué se llenó, qué revisar, qué falta y qué espera su aceptación. Función pura, en español.
 * (Etapa 1 del plan: un resumen simple. El panel completo con aceptar/editar/vaciar por campo es la Fase 3.)
 */
import type { Kind } from "./detect"
import { NEVER_KINDS } from "./detect"
import type { FieldState } from "./plan"

/** Estado final de cada campo tras intentar llenarlo: los del plan, más lo que pasó al escribir. */
export type OutcomeState = FieldState | "lleno" | "lleno_revisa" | "no_pude" | "aceptada"
export type Outcome = { key: string; label: string; kind: Kind; state: OutcomeState; required: boolean; reason?: string }

export type Summary = { headline: string; lines: string[]; llenos: number; total: number }

const short = (s: string) => (s.length > 42 ? s.slice(0, 41) + "…" : s)
const list = (o: Outcome[]) => o.map((x) => short(x.label || "(sin etiqueta)")).join(", ")

export function buildSummary(outcomes: Outcome[]): Summary {
  const llenos = outcomes.filter((o) => o.state === "lleno" || o.state === "lleno_revisa")
  // «Total» = los campos de los que la extensión se hace cargo: los que piden un dato del perfil (no sensibles, consentimientos ni preguntas abiertas).
  const total = outcomes.filter((o) => !["sensible", "consentimiento", "otro"].includes(o.state) && !NEVER_KINDS.has(o.kind) && o.kind !== "other").length
  const lines: string[] = []

  const revisa = outcomes.filter((o) => o.state === "lleno_revisa")
  if (revisa.length) lines.push(`Revisa lo que llené: ${list(revisa)}.`)

  const faltan = outcomes.filter((o) => o.required && (o.state === "sin_dato" || o.state === "no_pude" || o.state === "manual"))
  if (faltan.length) lines.push(`Te faltan (obligatorios): ${list(faltan)}.`)

  const tuyos = outcomes.filter((o) => !o.required && (o.state === "manual" || o.state === "no_pude"))
  if (tuyos.length) lines.push(`Llénalos tú: ${list(tuyos)}.`)

  const yaTenia = outcomes.filter((o) => o.state === "ya_tenia_valor")
  if (yaTenia.length) lines.push(`La página ya los tenía y no los cambié: ${list(yaTenia)}.`)

  const bloqueados = outcomes.filter((o) => o.state === "bloqueado")
  if (bloqueados.length) lines.push(`Bloqueados por la página: ${list(bloqueados)}.`)

  const aceptar = outcomes.filter((o) => o.state === "consentimiento")
  if (aceptar.length) lines.push(`Esperan tu aceptación: ${aceptar.length} ${aceptar.length === 1 ? "casilla" : "casillas"}. No las marqué.`)

  const aceptadas = outcomes.filter((o) => o.state === "aceptada")
  if (aceptadas.length) lines.push(`Casillas aceptadas: ${list(aceptadas)}.`)

  const sensibles = outcomes.filter((o) => o.state === "sensible")
  if (sensibles.length) lines.push(`${sensibles.length} ${sensibles.length === 1 ? "pregunta sensible" : "preguntas sensibles"} (género, salario, permiso de trabajo…): no se llenan solas.`)

  const yaTeniaN = outcomes.filter((o) => o.state === "ya_tenia_valor").length
  const headline =
    total === 0
      ? "No encontré campos para llenar en esta página."
      : llenos.length === 0 && yaTeniaN > 0
        ? "No cambié nada: la página ya tenía lleno lo que puedo llenar."
        : `Llené ${llenos.length} de ${total} ${total === 1 ? "campo" : "campos"}.`
  return { headline, lines, llenos: llenos.length, total }
}
