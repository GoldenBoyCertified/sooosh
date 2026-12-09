/**
 * El botón de enviar de la página: encontrarlo, llevar a la persona hasta él y, SOLO si ella lo pide con un clic suyo, pulsarlo (decisión de Juan, 7-dic-2026).
 * Garantías (las vigila una prueba estática y pruebas con Chromium):
 *  - `goTo` nunca envía: baja, enfoca y resalta.
 *  - `submitNow` exige un evento de clic REAL de la persona (`isTrusted`): un script de la página no puede disparar un envío por esta vía.
 *  - Es el ÚNICO `.click()` de la extensión sobre un botón de la página que no sea marcar una casilla aceptada por la persona.
 *  - No se toca ningún captcha: solo se avisa si lo hay.
 */
const FINAL = /^(enviar|enviar (solicitud|postulaci[oó]n|candidatura|aplicaci[oó]n)|submit( application)?|apply( now)?|send( application)?|postular(me)?|aplicar|solicitar|candidatar(-?se)?|finalizar|submeter|enviar candidatura)\b/i
const STEP = /^(continuar|continue|next|siguiente|seguinte|avan[cç]ar|guardar y continuar|save and continue)\b/i
const NEVER = /^(cancelar|cancel|volver|atr[aá]s|back|anterior|guardar borrador|save draft|cerrar|close)\b/i

export type SubmitCandidate = { el: HTMLElement; label: string; /** `false` si lo que hay es «Continuar»: un paso intermedio, no el envío. */ final: boolean }

const textOf = (el: Element) => ((el as HTMLInputElement).value && el.tagName === "INPUT" ? (el as HTMLInputElement).value : el.textContent || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim()

const visible = (el: Element) => {
  const h = el as HTMLElement
  if (typeof h.getClientRects !== "function") return true // linkedom no tiene layout
  return h.getClientRects().length > 0
}

export function findSubmit(root: ParentNode): SubmitCandidate | null {
  const all = Array.from(root.querySelectorAll<HTMLElement>("button, input[type=submit], input[type=button], [role=button]")).filter(
    (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-disabled") !== "true" && visible(el),
  )
  const found: SubmitCandidate[] = []
  for (const el of all) {
    const label = textOf(el)
    if (!label || NEVER.test(label)) continue
    const type = (el.getAttribute("type") || "").toLowerCase()
    if (FINAL.test(label) || (type === "submit" && !STEP.test(label))) found.push({ el, label, final: true })
    else if (STEP.test(label)) found.push({ el, label, final: false })
  }
  if (!found.length) return null
  // El envío está al final del formulario: el último candidato final; si solo hay pasos, el último paso.
  return [...found].reverse().find((c) => c.final) ?? found[found.length - 1]
}

const CAPTCHA = 'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[title*="captcha" i], .g-recaptcha, .h-captcha, [data-sitekey]'
const all = (doc: Document) => Array.from(doc.querySelectorAll<HTMLElement>(CAPTCHA))
export const hasCaptcha = (doc: Document) => all(doc).length > 0

/** El captcha que la persona PUEDE resolver: con tamaño real y dentro de la página (no la insignia fija de un captcha invisible, que no lleva a ninguna parte). */
export function findCaptcha(doc: Document): HTMLElement | null {
  return (
    all(doc).find((el) => {
      if (typeof el.getBoundingClientRect !== "function") return false
      const r = el.getBoundingClientRect()
      const cs = doc.defaultView?.getComputedStyle(el)
      return r.width >= 30 && r.height >= 30 && cs?.position !== "fixed" && cs?.visibility !== "hidden"
    }) ?? null
  )
}

/** Lleva a la persona hasta el botón: baja la página, lo enfoca (sin pulsarlo). No envía nada. */
export function goTo(c: SubmitCandidate): void {
  c.el.scrollIntoView?.({ block: "center", behavior: "smooth" })
  c.el.focus?.({ preventScroll: true })
}

/** Pulsa el botón de la página, pero SOLO si el clic viene de una persona. */
export function submitNow(c: SubmitCandidate, ev: { isTrusted: boolean }): { ok: boolean; reason?: string } {
  if (ev.isTrusted !== true) return { ok: false, reason: "El clic no vino de una persona." }
  if (!c.final) return { ok: false, reason: "Ese botón es un paso intermedio, no el envío." }
  c.el.click()
  return { ok: true }
}
