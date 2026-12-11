/**
 * El LLENADO: escribe en la página y COMPRUEBA que quedó. Usa solo el DOM estándar (se prueba con linkedom; la técnica contra frameworks reales se midió en la Fase 0).
 * Lo que enseñaron las pruebas en páginas reales:
 *  - Asignar `el.value = …` no basta: React lo ignora. Se usa el SETTER NATIVO del prototipo y se disparan `input` y `change`.
 *  - Llenar antes de que la página termine de cargarse se pierde (React restablece el valor): la extensión espera a que se calme (Fase 2) y aquí se LEE DE VUELTA.
 *  - Una máscara reformatea («+573001234567» → «+57 300 1234567»): se comparan solo los dígitos.
 *  - Un teléfono sin prefijo puede cambiar el país en silencio: por eso el teléfono llega siempre en formato internacional (ver profile.ts).
 */
import type { Kind } from "./detect"
import { norm } from "./dictionary"
import { shownValue, shownValues, type RawField } from "./fields"
import type { PlannedField } from "./plan"

type Win = { Event: typeof Event; DataTransfer?: typeof DataTransfer }
const view = (el: Element): Win => ((el.ownerDocument.defaultView as unknown) ?? globalThis) as Win

function fire(el: Element, type: string) {
  el.dispatchEvent(new (view(el).Event)(type, { bubbles: true }))
}

/** El setter de `value` del prototipo (el que no pasa por el rastreador de React). */
function nativeSetter(el: Element): ((v: string) => void) | null {
  let proto: object | null = Object.getPrototypeOf(el)
  while (proto) {
    const d = Object.getOwnPropertyDescriptor(proto, "value")
    if (d?.set) return (v) => d.set!.call(el, v)
    proto = Object.getPrototypeOf(proto)
  }
  return null
}

export const digitsOnly = (s: string) => s.replace(/\D/g, "")

/** ¿Lo que quedó en la página equivale a lo que se quiso escribir? */
export function sameValue(kind: Kind, expected: string, actual: string): boolean {
  if (kind === "phone") return digitsOnly(expected) === digitsOnly(actual) && digitsOnly(expected) !== ""
  return norm(expected) === norm(actual)
}

export function readBack(el: Element): string {
  const tag = el.tagName.toLowerCase()
  if (tag === "select") {
    const s = el as HTMLSelectElement
    const chosen = Array.from(s.options ?? []).find((o) => o.selected) ?? s.selectedOptions?.[0]
    return chosen?.textContent?.trim() ?? ""
  }
  return String((el as HTMLInputElement).value ?? el.getAttribute("value") ?? "")
}

export function setText(el: Element, value: string): boolean {
  const set = nativeSetter(el)
  if (!set) return false
  ;(el as HTMLElement).focus?.()
  set(value)
  fire(el, "input")
  fire(el, "change")
  ;(el as HTMLElement).blur?.()
  return true
}

export function chooseOption(el: Element, optionText: string): boolean {
  const select = el as HTMLSelectElement
  const opt = Array.from(select.options ?? []).find((o) => norm(o.textContent || "") === norm(optionText))
  if (!opt) return false
  // `selected` funciona en cualquier DOM; el setter nativo (si existe) deja a frameworks que vigilan `value` enterados.
  try {
    nativeSetter(el)?.(opt.value)
  } catch {
    /* un DOM sin setter de `value` en select: basta con `selected` */
  }
  opt.selected = true
  fire(el, "input")
  fire(el, "change")
  return true
}

/** Adjunta un archivo como lo haría una persona al elegirlo. En una página real usa `DataTransfer`; si no existe (entornos sin navegador), devuelve `false`. */
export function attachFile(el: Element, file: File): boolean {
  const DT = view(el).DataTransfer ?? (globalThis as { DataTransfer?: typeof DataTransfer }).DataTransfer
  if (!DT) return false
  const dt = new DT()
  dt.items.add(file)
  ;(el as HTMLInputElement).files = dt.files
  fire(el, "input")
  fire(el, "change")
  return ((el as HTMLInputElement).files?.length ?? 0) > 0
}

export type FillResult = { ok: boolean; reason?: string; actual?: string }

/** Escribe un valor planeado en el campo y lo verifica. NO se llama para `consentimiento`, `sensible` ni los estados que no llenan. */
export function applyPlanned(field: RawField, plan: PlannedField, opts: { file?: File } = {}): FillResult {
  if (plan.state !== "seguro" && plan.state !== "revisa") return { ok: false, reason: `el estado «${plan.state}» no se llena` }
  if (plan.value === undefined) return { ok: false, reason: "no hay valor" }
  const el = field.controls[0]
  if (!el) return { ok: false, reason: "el campo ya no está en la página" }

  if (field.type === "file") {
    if (!opts.file) return { ok: false, reason: "no hay archivo para adjuntar" }
    return attachFile(el, opts.file) ? { ok: true } : { ok: false, reason: "la página no aceptó el archivo" }
  }
  if (field.tag === "select") {
    if (!chooseOption(el, plan.value)) return { ok: false, reason: "la opción no está en el desplegable" }
    const actual = readBack(el)
    return sameValue(plan.kind, plan.value, actual) ? { ok: true, actual } : { ok: false, reason: "la página no tomó la opción", actual }
  }
  if (!setText(el, plan.value)) return { ok: false, reason: "no se pudo escribir en el campo" }
  const actual = readBack(el)
  return sameValue(plan.kind, plan.value, actual) ? { ok: true, actual } : { ok: false, reason: "lo escrito no quedó (la página lo cambió o lo borró)", actual }
}

// ---------------------------------------------------------------- consentimientos: solo cuando la persona pulsa «Aceptar» en el panel
const YES = /^(yes|yes i consent|i consent|i agree|i accept|accept|agree|si|sí|acepto|acepto los terminos|sim|concordo|eu concordo|eu aceito|aceito)\b/
const NO = /(\bno\b|do not|don t|not consent|nao|não|rechazo|no acepto)/

/** ¿Ya está aceptada en la página? (la marcó la persona antes, o la página la trae marcada). Para un par «Sí / No», cuenta la opción afirmativa. */
export function isConsentAccepted(field: RawField): boolean {
  const boxes = field.controls as HTMLInputElement[]
  if (!boxes.length) return false
  if (!field.group) return boxes[0].checked === true
  return boxes.some((b, i) => {
    const t = norm(field.options[i] ?? "")
    return b.checked && YES.test(t) && !NO.test(t)
  })
}

/** Marca la opción afirmativa de una casilla de aceptación (o de un par «Sí consiento / No consiento»). */
export function acceptConsent(field: RawField): FillResult {
  const boxes = field.controls as HTMLInputElement[]
  if (!boxes.length) return { ok: false, reason: "el campo ya no está en la página" }
  let target: HTMLInputElement | undefined
  if (field.group) {
    target = boxes.find((b, i) => {
      const t = norm(field.options[i] ?? "")
      return YES.test(t) && !NO.test(t)
    })
    if (!target) return { ok: false, reason: "no encontré la opción afirmativa" }
  } else {
    target = boxes[0]
  }
  if (!target.checked) {
    if (typeof target.click === "function") target.click()
    if (!target.checked) {
      target.checked = true
      fire(target, "input")
      fire(target, "change")
    }
  }
  return target.checked ? { ok: true } : { ok: false, reason: "la página no marcó la casilla" }
}

// ---------------------------------------------------------------- vaciar y deshacer (acciones de la persona en el panel)
/** Limpia un campo que se llenó. Vale para texto, desplegables nativos y archivos. */
export function clearField(field: RawField): FillResult {
  const el = field.controls[0]
  if (!el) return { ok: false, reason: "el campo ya no está en la página" }
  if (field.type === "file") {
    try {
      ;(el as HTMLInputElement).value = ""
    } catch {
      /* algunos entornos no dejan limpiar un archivo */
    }
    fire(el, "input")
    fire(el, "change")
    return ((el as HTMLInputElement).files?.length ?? 0) === 0 ? { ok: true } : { ok: false, reason: "la página no dejó quitar el archivo" }
  }
  if (field.tag === "select") {
    const first = (el as HTMLSelectElement).options?.[0]
    if (first) first.selected = true
    fire(el, "input")
    fire(el, "change")
    return { ok: true }
  }
  if (!setText(el, "")) return { ok: false, reason: "no se pudo vaciar el campo" }
  return readBack(el) === "" ? { ok: true } : { ok: false, reason: "la página volvió a escribir un valor", actual: readBack(el) }
}

/** Desmarca una casilla de aceptación que se había marcado («Deshacer» en el panel). */
export function undoConsent(field: RawField): FillResult {
  const boxes = field.controls as HTMLInputElement[]
  if (!boxes.length) return { ok: false, reason: "el campo ya no está en la página" }
  for (const b of boxes) {
    if (!b.checked) continue
    if (typeof b.click === "function") b.click()
    if (b.checked) {
      b.checked = false
      fire(b, "input")
      fire(b, "change")
    }
  }
  return boxes.some((b) => b.checked) ? { ok: false, reason: "la página no dejó desmarcarla" } : { ok: true }
}

/**
 * Descarga una copia del archivo que la extensión adjunta (el CV), para que la persona vea exactamente cuál se sube. Es un enlace de descarga de un archivo local,
 * no toca ningún botón de la página (por eso vive aquí, junto a los demás clics permitidos por la prueba de seguridad).
 */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file)
  const a = document.createElement("a")
  a.href = url
  a.download = file.name
  a.style.display = "none"
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// ---------------------------------------------------------------- desplegables personalizados (react-select y similares)
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Las opciones que muestra un desplegable personalizado abierto: las de su `aria-controls`; en react-select, las que llevan el id del campo en el suyo; y, si no, las de cualquier lista
 * de la página EXCEPTO la de países del teléfono (`iti`), que está siempre presente.
 */
function listOptions(input: Element): HTMLElement[] {
  const doc = input.ownerDocument
  const id = input.getAttribute("aria-controls")
  const menu = (id && doc.getElementById(id)) || null
  const all = Array.from((menu ?? doc).querySelectorAll<HTMLElement>('[role="option"]'))
  if (menu) return all
  const own = input.id ? all.filter((o) => o.id.includes(input.id)) : []
  if (own.length) return own
  return all.filter((o) => !o.id.startsWith("iti-") && !o.closest('[class*="iti"]'))
}

/** Abre el menú como lo haría una persona con el ratón: la secuencia completa sobre el CONTROL del desplegable (react-select ignora un `mousedown` suelto sobre el campo). */
function openMenu(input: Element): void {
  const control = (input.closest('[class*="control"]') as Element | null) ?? input
  const Mouse = (view(input) as unknown as { MouseEvent: typeof MouseEvent }).MouseEvent
  const win = view(input) as unknown as Window
  for (const type of ["pointerdown", "mousedown", "mouseup", "click"]) control.dispatchEvent(new Mouse(type, { bubbles: true, cancelable: true, button: 0, view: win }))
}

/**
 * Elige una opción en un desplegable personalizado escribiendo para filtrar y pulsando la opción que coincide EXACTAMENTE (una palabra completa, p. ej. «COP» en «COP - Peso»).
 * Si no hay una sola coincidencia, o la página no registra la elección (se lee lo que el widget muestra), no se deja nada escrito y se devuelve el motivo: lo llena la persona.
 * Solo se usa donde el valor es una moneda ya definida por la persona; no se improvisa en preguntas abiertas.
 */
export async function fillCombobox(el: Element, choose: string | ((options: string[]) => string | undefined)): Promise<FillResult> {
  const input = el as HTMLElement
  const clear = () => {
    nativeSetter(el)?.("")
    fire(el, "input")
    input.blur?.()
  }
  const set = nativeSetter(el)
  if (!set) return { ok: false, reason: "no se pudo escribir en el desplegable" }
  const optionsText = () => listOptions(el).map((o) => (o.textContent || "").trim())
  // `choose` puede ser un texto exacto (la moneda) o una función que decide mirando TODAS las opciones (el nivel de inglés).
  const matching = (): HTMLElement[] => {
    const all = listOptions(el)
    if (typeof choose === "function") {
      const picked = choose(optionsText())
      return picked === undefined ? [] : all.filter((o) => (o.textContent || "").trim() === picked)
    }
    const w = norm(choose)
    return all.filter((o) => norm(o.textContent || "").split(" ").includes(w))
  }
  const waitFor = async (pred: () => boolean) => {
    for (let i = 0; i < 20 && !pred(); i++) await sleep(100)
  }
  input.focus?.()
  openMenu(el)
  await waitFor(() => listOptions(el).length > 0)
  let exact = matching()
  if (exact.length === 0 && typeof choose === "string") {
    // Listas largas o que solo muestran opciones al buscar: se escribe para filtrar.
    set(choose)
    fire(el, "input")
    await waitFor(() => matching().length > 0)
    exact = matching()
  }
  if (exact.length !== 1) {
    clear()
    return { ok: false, reason: exact.length === 0 ? "no encontré una opción que corresponda" : "hay varias opciones parecidas" }
  }
  const chosen = (exact[0].textContent || "").trim()
  exact[0].click()
  await sleep(200)
  const shown = shownValue(el)
  const target = norm(typeof choose === "string" ? choose : chosen)
  const anyShown = shownValues(el).some((v) => norm(v) === norm(chosen) || norm(v).split(" ").includes(target))
  if (!anyShown && norm(shown) !== norm(chosen) && !norm(shown).split(" ").includes(target)) {
    clear()
    return { ok: false, reason: "la página no registró la opción elegida", actual: shown }
  }
  return { ok: true, actual: shown }
}

// ---------------------------------------------------------------- elegir entre opciones desde el panel
/** ¿El desplegable personalizado admite elegir varias opciones? (react-select lo marca en su lista abierta). */
function isMultiMenu(input: Element): boolean {
  const doc = input.ownerDocument
  const id = input.getAttribute("aria-controls")
  const menu = (id && doc.getElementById(id)) || null
  return !!(menu ?? doc).querySelector('[role="listbox"][aria-multiselectable="true"]') || input.closest('[class*="--is-multi"], [class*="multi"]') !== null
}

/** Abre un desplegable personalizado, lee los textos de sus opciones y lo vuelve a cerrar. Vacío si la página no mostró ninguna. */
export async function readComboboxOptions(el: Element): Promise<{ options: string[]; multiple: boolean }> {
  const input = el as HTMLElement
  input.focus?.()
  openMenu(el)
  for (let i = 0; i < 20 && listOptions(el).length === 0; i++) await sleep(100)
  const options = [...new Set(listOptions(el).map((o) => (o.textContent || "").trim()).filter(Boolean))]
  const multiple = isMultiMenu(el)
  // Se cierra como lo haría una persona: Escape y salir del campo.
  const Key = (view(el) as unknown as { KeyboardEvent: typeof KeyboardEvent }).KeyboardEvent
  el.dispatchEvent(new Key("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }))
  input.blur?.()
  return { options, multiple }
}

/** Elige `values` en un campo de opciones: select nativo, grupo de radios o casillas, o desplegable personalizado. Devuelve si quedó como se pidió (se lee de vuelta). */
export async function chooseValues(field: RawField, values: string[]): Promise<FillResult> {
  const el = field.controls[0]
  if (!el || values.length === 0) return { ok: false, reason: "no hay opción elegida" }
  const want = values.map((v) => norm(v))

  if (field.tag === "select") {
    const sel = el as HTMLSelectElement
    const opts = Array.from(sel.options ?? [])
    if (sel.multiple) for (const o of opts) o.selected = want.includes(norm(o.textContent || ""))
    else if (!chooseOption(el, values[0])) return { ok: false, reason: "la opción no está en el desplegable" }
    fire(el, "input")
    fire(el, "change")
    const chosen = opts.filter((o) => o.selected).map((o) => norm(o.textContent || ""))
    return want.every((w) => chosen.includes(w)) ? { ok: true, actual: values.join(", ") } : { ok: false, reason: "la página no tomó la opción" }
  }

  if (field.group) {
    const boxes = field.controls as HTMLInputElement[]
    boxes.forEach((box, i) => {
      const should = want.includes(norm(field.options[i] ?? ""))
      if (box.checked !== should && (box.type === "checkbox" || should)) box.click()
    })
    const ok = boxes.every((box, i) => box.checked === want.includes(norm(field.options[i] ?? "")))
    return ok ? { ok: true, actual: values.join(", ") } : { ok: false, reason: "la página no tomó la opción" }
  }

  // Desplegable personalizado: cada opción se elige abriendo el menú y pulsándola.
  for (const v of values) {
    const r = await fillCombobox(el, (opts) => opts.find((o) => norm(o) === norm(v)))
    if (!r.ok) return r
  }
  return { ok: true, actual: values.join(", ") }
}
