/**
 * El MODELO de la revisión (etapa 2): lo que el panel muestra y cómo cambia con cada acción de la persona. Todo son funciones puras sobre una lista de ítems,
 * así que se prueban sin navegador; el panel (panel/panel.ts) solo las pinta, y el script de contenido (src/content.ts) aplica los cambios en la página.
 *   Aceptar → el valor es correcto (queda «Confirmado»).   Aceptar los seguros → confirma todos los «Seguro».
 *   Editar  → la persona escribió otro valor.               Vaciar → se limpió el campo y queda para la persona.
 *   Aceptar (consentimiento) → la casilla se marcó porque la persona lo pidió; «Deshacer» la desmarca.
 */
import type { Choice } from "./fields"
import type { PlannedField } from "./plan"
import { buildSummary, type Outcome, type Summary } from "./summary"

export type ReviewItem = Outcome & { value?: string; confirmed: boolean; /** Si es un campo de elegir entre opciones: se elige en el panel con una lista, no escribiendo. */ choice?: Choice }

export function toItems(plan: PlannedField[], outcomes: Outcome[]): ReviewItem[] {
  return outcomes.map((o, i) => ({ ...o, value: plan[i]?.value, confirmed: plan[i]?.confirmed === true }))
}

const map = (items: ReviewItem[], key: string, f: (i: ReviewItem) => ReviewItem) => items.map((i) => (i.key === key ? f(i) : i))

/** La persona acepta el valor que se llenó. */
export const confirmItem = (items: ReviewItem[], key: string) =>
  map(items, key, (i) => (i.state === "lleno" || i.state === "lleno_revisa" ? { ...i, confirmed: true } : i))

/** «Aceptar los seguros»: confirma de una vez todo lo que se llenó con confianza alta. Lo que pide revisión no se toca. */
export const confirmSafe = (items: ReviewItem[]) => items.map((i) => (i.state === "lleno" ? { ...i, confirmed: true } : i))

/** La persona escribió otro valor: queda lleno y confirmado (lo puso ella). */
export const edited = (items: ReviewItem[], key: string, value: string) =>
  map(items, key, (i) => ({ ...i, state: "lleno", value, confirmed: true, reason: "Lo corregiste tú." }))

/** La persona vació el campo: pasa a «te falta», y es suyo. */
export const cleared = (items: ReviewItem[], key: string) =>
  map(items, key, (i) => ({ ...i, state: "sin_dato", value: undefined, confirmed: false, reason: "Lo vaciaste: lo llenas tú." }))

export const accepted = (items: ReviewItem[], key: string) => map(items, key, (i) => (i.state === "consentimiento" ? { ...i, state: "aceptada", reason: undefined } : i))
export const unaccepted = (items: ReviewItem[], key: string) => map(items, key, (i) => (i.state === "aceptada" ? { ...i, state: "consentimiento" } : i))

export type Sections = {
  /** Llenados con una señal débil o deducidos y que la persona aún no confirmó. */
  revisar: ReviewItem[]
  /** Llenados que no piden revisión, o que ya confirmó. */
  llenos: ReviewItem[]
  /** Sin dato, que no se pudieron llenar o que la página dejó a la persona. Los obligatorios primero. */
  faltan: ReviewItem[]
  porAceptar: ReviewItem[]
  aceptadas: ReviewItem[]
  /** La página ya los tenía o los bloqueó. */
  yaTenia: ReviewItem[]
  sensibles: number
}

export function sectionsOf(items: ReviewItem[]): Sections {
  const faltan = items.filter((i) => ["sin_dato", "no_pude", "manual"].includes(i.state))
  faltan.sort((a, b) => Number(b.required) - Number(a.required))
  return {
    revisar: items.filter((i) => i.state === "lleno_revisa" && !i.confirmed),
    llenos: items.filter((i) => i.state === "lleno" || (i.state === "lleno_revisa" && i.confirmed)),
    faltan,
    porAceptar: items.filter((i) => i.state === "consentimiento"),
    aceptadas: items.filter((i) => i.state === "aceptada"),
    yaTenia: items.filter((i) => i.state === "ya_tenia_valor" || i.state === "bloqueado"),
    sensibles: items.filter((i) => i.state === "sensible").length,
  }
}

export type Readiness = {
  /** ¿Se puede enviar? Solo si nada obligatorio queda sin llenar ni sin aceptar. */
  ready: boolean
  /** Etiquetas de lo obligatorio que falta. */
  missing: string[]
  /** Cuántos campos llenados siguen esperando que la persona los confirme (no bloquea el envío; se avisa). */
  pendingReview: number
}

export function readiness(items: ReviewItem[]): Readiness {
  const missing = items.filter((i) => i.required && ["sin_dato", "no_pude", "manual", "consentimiento"].includes(i.state)).map((i) => i.label || "(sin etiqueta)")
  return { ready: missing.length === 0, missing, pendingReview: items.filter((i) => i.state === "lleno_revisa" && !i.confirmed).length }
}

export const summaryOf = (items: ReviewItem[]): Summary => buildSummary(items)
