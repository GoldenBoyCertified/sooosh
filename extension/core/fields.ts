/**
 * Extrae los CAMPOS LÓGICOS de un formulario: un campo de texto, un desplegable, un archivo, o un GRUPO de radios/casillas (que es una sola pregunta).
 * Solo usa la API estándar de DOM que existe también en linkedom (pruebas): `querySelector`, `closest`, `getAttribute`, `contains`… (sin `innerText` ni `labels`).
 * Lo que mostró la Fase 0 (docs/INFORME-FASE-0-EXTENSION.md): no se puede depender de `<form>` (Ashby usa div), la etiqueta de un radio es su RESPUESTA
 * (la pregunta es la del grupo) y las etiquetas vienen duplicadas («Email* Email»).
 */

export type RawField = {
  /** Identificador estable dentro de la página: `id`, si no `name`, si no la posición. */
  key: string
  tag: string
  type: string
  role: string
  name: string
  id: string
  autocomplete: string
  placeholder: string
  required: boolean
  /** Etiqueta limpia de la pregunta (para un grupo de radios/casillas, el enunciado del grupo). */
  label: string
  /** Para radios y casillas: el texto de cada opción. Para un `select`: sus opciones. */
  options: string[]
  /** `true` si es un grupo de radios o casillas (varios controles, una pregunta). */
  group: boolean
  /** Controles del campo (uno, o todos los de un grupo). */
  controls: Element[]
  /** Desactivado (`disabled`): la página no deja escribir. Un grupo cuenta como desactivado solo si lo están todos sus controles. */
  disabled: boolean
  /** De solo lectura (`readonly`). */
  readOnly: boolean
  /**
   * La página ya lo tiene lleno (valor escrito, opción elegida, casilla marcada, archivo adjunto). Principio 8 del plan: nunca se pisa.
   * Es una lectura de MEJOR ESFUERZO: un desplegable personalizado (react-select) guarda el valor elegido fuera de su `input`, y eso solo se ve en la página viva (Fase 2).
   */
  hasValue: boolean
  /** El texto que el campo tiene ahora (vacío en grupos y archivos). Sirve para distinguir un campo lleno de uno que solo trae un prefijo («+57»). */
  value: string
  /**
   * Widget personalizado (react-select, autocompletado de ubicaciones, selector de prefijo…): acepta texto escrito pero no REGISTRA la selección.
   * Escribir ahí y dar el campo por lleno sería mentir (medido en la Fase 0), así que el plan lo deja «manual» hasta que se soporte (Fase 6).
   */
  custom: boolean
  /**
   * Texto del ENTORNO del campo, aparte de su etiqueta: lo que la página enlaza con `aria-describedby` (ayudas; no los errores) y los textos cortos pegados al campo en su contenedor
   * (el «COP» que Bold pone junto a la cifra). Solo lo usa la lectura de preguntas de salario; vacío si no hay nada.
   */
  context: string
}

/** El texto del entorno de un campo (ver `RawField.context`). */
export function contextOf(el: Element): string {
  const parts: string[] = []
  const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean)
  const doc = el.ownerDocument
  for (const id of ids) {
    if (/-(error|errors)$/i.test(id)) continue
    const t = doc?.getElementById(id)
    if (!t || t.getAttribute("role") === "alert") continue
    const text = squash(t.textContent || "")
    if (text) parts.push(text.slice(0, 200))
  }
  for (const sib of Array.from(el.parentElement?.children ?? [])) {
    if (sib === el || sib.getAttribute("role") === "alert") continue
    if (sib.querySelector(CONTROL) || /^(label|script|style|button)$/i.test(sib.tagName)) continue
    const text = squash(sib.textContent || "")
    if (text && text.length <= 24) parts.push(text)
  }
  return [...new Set(parts)].join(" ")
}

/** ¿El control es un widget personalizado y no un campo nativo? */
export function isCustomWidget(el: Element): boolean {
  const role = (el.getAttribute("role") || "").toLowerCase()
  return role === "combobox" || role === "listbox" || el.hasAttribute("aria-haspopup") || el.hasAttribute("aria-autocomplete") || el.getAttribute("aria-expanded") !== null
}

/**
 * Lo que un desplegable personalizado MUESTRA como elegido (react-select: el «valor único» junto al campo). El `input` de esos widgets está vacío aunque ya haya una opción,
 * p. ej. el país de Greenhouse, que la propia página elige al escribir el teléfono internacional. Vacío si no se ve ninguno.
 */
export function shownValue(el: Element): string {
  let n: Element | null = el
  for (let i = 0; i < 5 && n; i++) {
    n = n.parentElement
    const v = n?.querySelector('[class*="single-value"], [class*="singleValue"]')
    if (v) return squash(v.textContent || "")
  }
  return ""
}

/** Todo lo que un desplegable personalizado muestra como elegido: el valor único o, si admite varios, cada uno de los valores. */
export function shownValues(el: Element): string[] {
  let n: Element | null = el
  for (let i = 0; i < 5 && n; i++) {
    n = n.parentElement
    const found = n ? Array.from(n.querySelectorAll('[class*="single-value"], [class*="singleValue"], [class*="multi-value__label"], [class*="multiValue"] > div:first-child')) : []
    if (found.length) return found.map((v) => squash(v.textContent || "")).filter(Boolean)
  }
  return []
}

/** ¿El control ya trae algo? Mira la propiedad viva si existe (página real) y, si no, el atributo (HTML guardado). */
export function controlHasValue(el: Element): boolean {
  const tag = el.tagName.toLowerCase()
  const type = (el.getAttribute("type") || "").toLowerCase()
  if (type === "checkbox" || type === "radio") return (el as HTMLInputElement).checked === true || el.hasAttribute("checked")
  if (type === "file") return ((el as HTMLInputElement).files?.length ?? 0) > 0
  if (tag === "select") {
    const chosen = (el as HTMLSelectElement).selectedOptions?.[0] ?? Array.from(el.querySelectorAll("option")).find((o) => o.hasAttribute("selected"))
    const text = squash(chosen?.textContent || "")
    return !!chosen && !!text && !/^(select|selecciona|seleccione|elige|escolha|choose|please select|-+|\.{3})/i.test(text)
  }
  const live = "value" in el ? String((el as HTMLInputElement).value ?? "") : ""
  if (squash(live || el.getAttribute("value") || "") !== "") return true
  return isCustomWidget(el) && shownValue(el) !== ""
}

const CONTROL =
  "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=image]):not([type=reset]), textarea, select, [role=combobox]:not(input)"

const squash = (s: string) => s.replace(/\s+/g, " ").trim()
const textOf = (n: Element | null | undefined) => (n ? squash(n.textContent || "") : "")
/** Texto de una etiqueta SIN el de los controles que envuelve (un `<label>` que contiene un `select` traería todas sus opciones). */
function ownText(n: Element | null | undefined): string {
  if (!n) return ""
  const copy = n.cloneNode(true) as Element
  copy.querySelectorAll("select, textarea, input, option, script, style").forEach((c) => c.remove())
  return squash(copy.textContent || "")
}
/** Controles que no son campos de la persona: validadores ocultos para accesibilidad (react-select) y el de reCAPTCHA. */
const isNoise = (el: Element) => el.getAttribute("aria-hidden") === "true" || /^g-recaptcha-response/.test(el.getAttribute("id") || "")

/** Quita asteriscos y «(opcional)» y los textos repetidos («Email Email» → «Email»). */
export function cleanLabel(s: string): string {
  // Lever mete su texto de interfaz dentro de la etiqueta («Current location No location found. Try entering…», «Resume/CV ATTACH RESUME/CV Couldn't auto-read…»).
  const t = squash(s.replace(/[*✱]/g, " ").replace(/\((optional|opcional)\)/gi, " ").replace(/\s*(No location found\b|ATTACH RESUME\/CV|Couldn.t auto-read)[\s\S]*$/i, ""))
  const w = t.split(" ")
  if (w.length >= 2 && w.length % 2 === 0) {
    const h = w.length / 2
    if (w.slice(0, h).join(" ") === w.slice(h).join(" ")) return w.slice(0, h).join(" ")
  }
  return t
}

function labelFor(el: Element): string {
  const doc = el.ownerDocument
  const id = el.getAttribute("id")
  const found: string[] = []
  if (id) for (const l of Array.from(doc.querySelectorAll("label"))) if (l.getAttribute("for") === id) found.push(ownText(l))
  const wrap = el.closest("label")
  if (wrap) found.push(ownText(wrap))
  const by = el.getAttribute("aria-labelledby")
  if (by) for (const i of by.split(/\s+/)) found.push(textOf(doc.getElementById(i)))
  const al = el.getAttribute("aria-label")
  if (al) found.push(al)
  let first = found.find((f) => squash(f))
  if (!first) {
    let n = el.parentElement
    for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
      const l = n.querySelector("label, legend, [class*=label], [class*=Label]")
      if (l && !l.contains(el)) {
        first = textOf(l)
        break
      }
    }
  }
  return cleanLabel(first ?? "")
}

function lowestCommonAncestor(els: Element[]): Element | null {
  let n: Element | null = els[0]?.parentElement ?? null
  while (n && !els.every((e) => n!.contains(e))) n = n.parentElement
  return n
}

/** El enunciado de un grupo de radios/casillas: `fieldset > legend`, o `aria-labelledby` del grupo, o el último texto corto antes de las opciones. */
function groupQuestion(controls: Element[], optionTexts: string[]): string {
  const doc = controls[0].ownerDocument
  const fs = controls[0].closest("fieldset, [role=radiogroup], [role=group]")
  if (fs) {
    const legend = fs.querySelector("legend")
    if (legend && textOf(legend)) return cleanLabel(textOf(legend))
    const by = fs.getAttribute("aria-labelledby")
    if (by) {
      const t = by.split(/\s+/).map((i) => textOf(doc.getElementById(i))).filter(Boolean)[0]
      if (t) return cleanLabel(t)
    }
    const al = fs.getAttribute("aria-label")
    if (al) return cleanLabel(al)
  }
  const optionSet = new Set(optionTexts.map((o) => cleanLabel(o)))
  let n = lowestCommonAncestor(controls)
  for (let up = 0; up < 5 && n; up++, n = n.parentElement) {
    const candidates = Array.from(n.querySelectorAll("label, legend, h1, h2, h3, h4, h5, h6, p, span, div")).filter((c) => {
      const t = cleanLabel(textOf(c))
      if (!t || t.length > 220 || optionSet.has(t)) return false
      if (controls.some((k) => c.contains(k))) return false
      // Debe ir ANTES de la primera opción en el documento.
      return !!(c.compareDocumentPosition(controls[0]) & 4)
    })
    const last = candidates[candidates.length - 1]
    if (last) return cleanLabel(textOf(last))
  }
  return ""
}

export function collectFields(root: ParentNode): RawField[] {
  const els = Array.from(root.querySelectorAll(CONTROL)).filter((el) => !isNoise(el))
  const used = new Set<Element>()
  const out: RawField[] = []
  const counts = new Map<string, number>()

  for (const el of els) {
    if (used.has(el)) continue
    const type = (el.getAttribute("type") || "").toLowerCase()
    const name = el.getAttribute("name") || ""
    const isChoice = type === "radio" || type === "checkbox"
    let controls: Element[] = [el]
    if (isChoice && name) {
      controls = els.filter((o) => (o.getAttribute("type") || "").toLowerCase() === type && o.getAttribute("name") === name)
      if (type === "checkbox" && controls.length < 2) controls = [el]
    }
    controls.forEach((c) => used.add(c))
    const group = isChoice && controls.length > 1
    const optionTexts = group ? controls.map((c) => labelFor(c)) : []
    const tag = el.tagName.toLowerCase()
    const label = group ? groupQuestion(controls, optionTexts) : labelFor(el)
    // Clave estable: id, si no name, si no la etiqueta; si se repite en la página, `~2`, `~3`… (por orden en el documento).
    const base = (el.getAttribute("id") || name || `${tag}:${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`) + (group ? "[]" : "")
    const seen = (counts.get(base) ?? 0) + 1
    counts.set(base, seen)
    const key = seen === 1 ? base : `${base}~${seen}`
    out.push({
      key,
      tag,
      type,
      role: el.getAttribute("role") || "",
      name,
      id: el.getAttribute("id") || "",
      autocomplete: el.getAttribute("autocomplete") || "",
      placeholder: el.getAttribute("placeholder") || "",
      required: el.hasAttribute("required") || el.getAttribute("aria-required") === "true",
      label,
      options: group ? optionTexts : tag === "select" ? Array.from(el.querySelectorAll("option")).map((o) => squash(o.textContent || "")) : [],
      group,
      controls,
      disabled: controls.every((c) => c.hasAttribute("disabled") || c.getAttribute("aria-disabled") === "true"),
      readOnly: controls.every((c) => c.hasAttribute("readonly") || c.getAttribute("aria-readonly") === "true"),
      hasValue: controls.some(controlHasValue),
      value: group || type === "file" || isChoice ? "" : tag === "select" ? "" : String((el as HTMLInputElement).value ?? el.getAttribute("value") ?? "") || (isCustomWidget(el) ? shownValue(el) : ""),
      custom: controls.some(isCustomWidget),
      context: group ? "" : contextOf(el),
    })
  }
  return out
}

/** Cómo se elige en un campo de opciones: las opciones (si ya se ven) y si admite varias. `lazy` = un desplegable personalizado, cuyas opciones solo se ven al abrirlo. */
export type Choice = { options: string[]; multiple: boolean; lazy?: boolean }
const PLACEHOLDER = /^(select|selecciona|seleccione|elige|escolha|choose|please select|-+|\.{3}|—|–)/i

/** Si el campo es de elegir entre opciones, cuáles son. Un campo de texto devuelve `undefined`. Lo que no es una opción real («Select…») no se cuenta. */
export function choiceOf(f: RawField): Choice | undefined {
  const first = f.controls[0]
  if (!first) return undefined
  if (f.group) return f.options.length >= 2 ? { options: f.options.filter((o) => o), multiple: (first.getAttribute("type") || "").toLowerCase() === "checkbox" } : undefined
  if (f.tag === "select") {
    const options = f.options.filter((o) => o && !PLACEHOLDER.test(o))
    return options.length ? { options, multiple: first.hasAttribute("multiple") } : undefined
  }
  if (f.custom && f.type !== "file") return { options: [], multiple: false, lazy: true }
  return undefined
}
