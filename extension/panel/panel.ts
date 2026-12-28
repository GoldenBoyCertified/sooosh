/**
 * El panel de revisión (etapa 2 del plan). Vive en un Shadow DOM dentro de la página de la empresa (cuarta excepción a «solo shadcn»):
 * colores y radio GENERADOS desde los tokens de la app (`tokens.generated.ts`), solo tema oscuro, textos en español.
 * Lo que cuenta la página (etiquetas, valores) se pone SIEMPRE con `textContent`, nunca como HTML.
 * Es solo la VISTA: no sabe escribir en la página. Cada acción de la persona sale por `PanelHandlers` y la aplica `src/content.ts`.
 * Greenhouse reconstruye el documento al terminar de cargar y elimina lo que no es suyo (medido en la Fase 0): si el panel se quita, se vuelve a colocar.
 */
import { norm } from "../core/dictionary"
import { readiness, sectionsOf, type ReviewItem } from "../core/review"
import { ArrowDown01Icon, ArrowRight01Icon, Cancel01Icon, Download02Icon, Edit02Icon, File02Icon, FullScreenIcon, MinusSignIcon, RefreshIcon, TaskDone01Icon, Tick02Icon, Upload02Icon } from "@hugeicons/core-free-icons"
import { enter, fold, play, reduced, snapshot } from "./fx"
import { logoSvg } from "./logo"
import { PANEL_TOKENS_CSS } from "./tokens.generated"

const HOST_ID = "sooosh-panel-host"

const CSS = `${PANEL_TOKENS_CSS}
:host{all:initial}
*{box-sizing:border-box}
.p{--ink:var(--primary-foreground);--paper:var(--primary);--soft:color-mix(in srgb,var(--ink) 58%,transparent);--line:color-mix(in srgb,var(--ink) 10%,transparent);--inputb:color-mix(in srgb,var(--ink) 15%,transparent);--ringc:color-mix(in srgb,var(--ink) 50%,transparent);--ring50:color-mix(in srgb,var(--ink) 25%,transparent);position:fixed;right:1rem;bottom:1rem;z-index:2147483647;width:min(24rem,calc(100vw - 2rem));max-height:calc(100vh - 2rem);display:flex;flex-direction:column;gap:.5rem;padding:1rem;border-radius:calc(var(--radius) * 2);border:1px solid var(--line);background:var(--paper);box-shadow:0 1px .5rem color-mix(in srgb,var(--background) 10%,transparent);color:var(--ink);overflow:hidden;font:400 .9375rem/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
.top{display:flex;align-items:center;justify-content:space-between;gap:.5rem}
.h{margin:0;font-weight:600;font-size:1.0625rem}
.acts{display:flex;align-items:center;gap:.25rem}
.opts{display:flex;flex-direction:column;gap:.125rem;max-height:15rem;overflow:auto}
.opt{display:flex;align-items:flex-start;gap:.625rem;padding:.5rem .5rem;border-radius:var(--radius);cursor:pointer;font-size:.9375rem;line-height:1.35}
.opt:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}
.opt input{flex:none;width:1rem;height:1rem;margin:.15rem 0 0;accent-color:var(--ink)}
.p.mini{flex-direction:row;align-items:center;gap:.5rem;padding:.5rem .5rem .5rem .75rem;border-radius:999px}
.mini .mt{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;font-size:.875rem}
.mini .cnt{flex:none;min-width:1.5rem;height:1.5rem;padding:0 .4rem;border-radius:999px;background:var(--ink);color:var(--paper);font-size:.75rem;font-weight:600;display:inline-flex;align-items:center;justify-content:center}
.brandrow{display:flex;align-items:center;justify-content:space-between;gap:.5rem;margin:0 -1rem .25rem;padding:0 1rem .75rem;border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:.625rem;font-weight:600;font-size:.9375rem;line-height:1}
.brand svg{display:block;flex:none}
.lg-box{fill:var(--ink)}
.lg-ray{fill:var(--paper)}
.pct{font-weight:600;font-size:1.0625rem;font-variant-numeric:tabular-nums;color:var(--soft)}
.bar{position:absolute;left:0;right:0;bottom:0;height:.25rem;background:var(--line)}
.bar>i{display:block;height:100%;background:var(--ink);transition:width .2s ease-out}
.tools{display:flex;align-items:center;gap:.5rem}
.l,.note{margin:0;font-size:.8125rem;color:var(--soft)}
.warn{margin:0;font-size:.8125rem;color:var(--ink)}
.sum{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.acts{display:flex;flex-wrap:wrap;gap:.25rem}
.list{display:flex;flex-direction:column;gap:.75rem;overflow:auto;min-height:0}
.sec{display:flex;flex-direction:column;gap:.25rem}
.sh{margin:0;font-size:1.0625rem;font-weight:600;line-height:1.25;color:var(--ink)}
ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.25rem .5rem;padding:.5rem 0;border-top:1px solid var(--line)}
.row:first-child{border-top:0}
.txt{display:flex;flex-direction:column;min-width:0}
.lbl{all:unset;cursor:pointer;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.legalrow{grid-template-columns:auto minmax(0,1fr) auto;column-gap:.625rem}
.legal{margin:0;font-size:.875rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.legal.open{white-space:normal;overflow:auto;max-height:10rem;overflow-wrap:anywhere}
.cb{position:relative;width:1rem;height:1rem;padding:0;border-radius:4px;border:1px solid color-mix(in srgb,var(--ink) 35%,transparent);background:transparent;display:inline-flex;align-items:center;justify-content:center;flex:none;transition:background-color .15s,border-color .15s}
.cb::after{content:"";position:absolute;inset:-.5rem -.75rem}
.cb[aria-checked="true"]{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.cb svg{width:.875rem;height:.875rem}
.val{margin:0;font-size:.8125rem;color:var(--soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.editview{display:flex;flex-direction:column;gap:.5rem}
.edlabel{margin:0;font-size:1.0625rem;font-weight:600;line-height:1.25}
/* Campo de edición con los mismos estados que el Input de shadcn: borde gris, foco (borde + aro interior suave), inactivo y no válido. */
input.big{display:block;width:100%;flex:none;height:2.75rem;padding:.25rem .875rem;font-size:1rem;border-radius:.75rem;border:1px solid var(--inputb);background:transparent;outline:none;transition:border-color .15s,box-shadow .15s}
input.big::placeholder{color:var(--soft)}
input.big:focus-visible{border-color:var(--ringc);box-shadow:inset 0 0 0 2px var(--ring50)}
input.big:disabled{pointer-events:none;cursor:not-allowed;background:color-mix(in srgb,var(--ink) 5%,transparent);opacity:.5}
input.big[aria-invalid="true"]{border-color:var(--destructive);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--destructive) 20%,transparent)}
.drop{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.5rem;height:7rem;padding:0 1rem;border:1px dashed var(--inputb);border-radius:.75rem;cursor:pointer;font-size:.875rem;color:var(--soft);transition:border-color .15s,background-color .15s,box-shadow .15s}
.drop:hover,.drop.over{border-color:var(--ringc);background:color-mix(in srgb,var(--ink) 5%,transparent)}
.drop:focus-within{border-color:var(--ringc);box-shadow:inset 0 0 0 2px var(--ring50)}
.drop[aria-invalid="true"]{border-color:var(--destructive);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--destructive) 20%,transparent)}
.dico{display:inline-flex;color:var(--ink)}
.dico svg{width:1.5rem;height:1.5rem}
.dmsg{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sr{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.why{margin:0;font-size:.8125rem;color:var(--soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tag{font-size:.75rem;color:var(--soft)}
.ra{display:flex;gap:.25rem;align-items:center}
.row>.ra,.row>.edit{grid-column:auto}
.edit{grid-column:1 / -1;display:flex;gap:.25rem;align-items:center}
/* Sin anillo de foco (decisión de Juan): al navegar con Tab el elemento solo se tiñe levemente. */
.lbl:focus-visible,button:focus-visible,input:focus-visible{outline:none}
button:focus-visible:not(.b):not(.cb){background:var(--line)}
button.b:focus-visible{opacity:.85}
.cb:focus-visible{border-color:var(--ink)}
button{font:inherit;cursor:pointer;border:0;background:transparent;color:var(--ink)}
.ib{width:2rem;height:2rem;padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:1rem;line-height:1;flex:none}
.ib:hover,.pb:hover{background:var(--line)}
.ib.b.done,.pb.b.done{background:var(--success);color:var(--paper);border-color:transparent}
button.done:disabled{opacity:1;cursor:default}
.ib.sm{width:1.75rem;height:1.75rem}
.ib.b{background:var(--ink);color:var(--paper)}
.pb{height:2rem;padding:0 .875rem;border-radius:999px;font-size:.875rem;white-space:nowrap;font-weight:500;border:1px solid var(--line)}
.pb.b{background:var(--ink);color:var(--paper);border-color:transparent}
.list>.pb{align-self:flex-start}
.chead{min-height:2rem;display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;column-gap:.125rem;row-gap:0}
.chead .sh{margin-right:.375rem}
.chead .sh{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sd{grid-column:1 / -1;margin:0;font-size:.8125rem;line-height:1.25;color:var(--soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pb.sm{height:1.75rem;padding:0 .75rem;font-size:.8125rem;overflow:hidden}
.pb.done{padding:0;width:1.75rem;display:inline-flex;align-items:center;justify-content:center}
.pb.done svg{width:.875rem;height:.875rem}
.lnk{align-self:flex-start;padding:0;font-size:.8125rem;text-decoration:underline;color:var(--ink)}
.foot{display:flex;flex-direction:column;gap:.5rem;padding:0;margin-top:.75rem}
.fa{display:flex;gap:.5rem}
.fa .pb{flex:1;height:2.75rem;justify-content:center;font-size:.9375rem}
.fn{display:flex;flex-direction:column;align-items:center;gap:.25rem;padding:0 .5rem;text-align:center}
.foot .lnk{align-self:center}
.sht{all:unset;cursor:pointer}
.sht:focus-visible{outline:none}
.body{display:grid;grid-template-rows:0fr;visibility:hidden;transition:grid-template-rows .22s ease-out,visibility 0s .22s}
.body.open{grid-template-rows:1fr;visibility:visible;transition:grid-template-rows .22s ease-out,visibility 0s}
.inner{overflow:hidden;min-height:0}
.ib svg{transition:transform .22s ease-out}
.ib.open svg{transform:rotate(180deg)}
.ib.right.open svg{transform:rotate(90deg)}
@media (prefers-reduced-motion:reduce){.body,.body.open,.ib svg{transition:none}}
button:disabled{opacity:.45;cursor:not-allowed}
input{font:inherit;color:var(--ink);min-width:0}
.ring{position:fixed;z-index:2147483646;pointer-events:none;border:2px solid var(--primary);border-radius:.5rem;box-shadow:0 0 0 2px var(--background)}
`

export type SubmitInfo = { found: boolean; label?: string; final?: boolean; captcha: boolean; /** `true` si hay un captcha a la vista al que se puede llevar a la persona. */ captchaVisible?: boolean }
export type PanelView = { headline: string; lines: string[]; items: ReviewItem[]; showSend: boolean; submit: SubmitInfo; notice?: string; /** Un enlace que la persona puede abrir (p. ej. el formulario que está dentro de un marco): solo http(s), en una pestaña nueva. */ link?: { href: string; label: string }; /** 0–100 mientras trabaja: barra pegada al borde inferior y porcentaje. */ progress?: number }
export type PanelHandlers = {
  confirm(key: string): void
  confirmSafe(): void
  edit(key: string, value: string): void
  clear(key: string): void
  accept(key: string): void
  undoAccept(key: string): void
  goToField(key: string): void
  /** La persona eligió otro archivo para un campo de carga: se adjunta en la página. */
  uploadFile(key: string, file: File): void
  /** Las opciones de un campo de elegir (un desplegable personalizado se abre para leerlas). `null` si no se pudieron leer: se llena a mano en la página. */
  loadChoices(key: string): Promise<{ options: string[]; multiple: boolean } | null>
  /** La persona eligió una o varias opciones en el panel: se eligen en la página. */
  choose(key: string, values: string[]): void
  /** ¿Este archivo es el que la extensión adjuntó (el CV de «Conectar»)? Si sí, se ofrece descargarlo para que la persona vea cuál se sube. */
  canDownload(key: string): boolean
  /** Descarga una copia del archivo que la extensión adjuntó. */
  downloadFile(key: string): void
  hover(key: string | null): void
  goToSubmit(): void
  goToCaptcha(): void
  send(ev: Event): void
  /** Volver a leer la página (formularios por pasos: la página mostró campos nuevos). */
  rescan(): void
  close(): void
}

type Host = HTMLElement & { __shadow?: ShadowRoot }
/** Versión reducida: una píldora con lo esencial, para que el panel no tape la página. Se conserva entre lecturas. */
let collapsed = false
/** Se activa al reducir o expandir: el siguiente dibujo se anima de una forma a la otra (altura, forma y desenfoque). */
let morph = false
/** La persona está eligiendo entre las opciones de un campo (radios si admite una, casillas si admite varias). */
let choosing: { key: string; options: string[]; multiple: boolean; picked: Set<string>; loading: boolean } | null = null
let editing: string | null = null
let confirmingSend = false
const expanded = new Set<string>()
let last: { view: PanelView; h: PanelHandlers } | null = null
let stopKeeping: (() => void) | null = null

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s)

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

/** Íconos de Hugeicons (versión gratuita, MIT), los mismos dibujos que la app (`components/icons.tsx`). Los datos del ícono se vuelven un `<svg>` con el DOM, nunca con HTML. */
type Glyph = readonly (readonly [string, { readonly [key: string]: string | number }])[]
const ICONS: Record<string, Glyph> = { "✓": Tick02Icon, "✎": Edit02Icon, "×": Cancel01Icon, "▾": ArrowDown01Icon, "›": ArrowRight01Icon, "⇪": Upload02Icon, "▤": File02Icon, "⟳": RefreshIcon, "⤓": Download02Icon, "▁": MinusSignIcon, "⤢": FullScreenIcon, "≡": TaskDone01Icon }
function icon(glyph: string): SVGElement | null {
  const node = ICONS[glyph]
  if (!node) return null
  const NS = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(NS, "svg")
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: 16, height: 16, fill: "none", "aria-hidden": "true" })) svg.setAttribute(k, String(v))
  for (const [tag, attrs] of node) {
    const el = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(attrs)) if (k !== "key") el.setAttribute(k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), String(v))
    svg.append(el)
  }
  return svg
}

function btn(text: string, opts: { action: string; id?: string; primary?: boolean; icon?: boolean; label?: string; disabled?: boolean }, onClick: (ev: MouseEvent) => void): HTMLButtonElement {
  const svg = opts.icon ? icon(text) : null
  const b = el("button", `${opts.icon ? "ib" : "pb"}${opts.primary ? " b" : ""}`, svg ? undefined : text)
  if (svg) b.append(svg)
  b.type = "button"
  b.dataset.action = opts.action
  if (opts.id) b.dataset.id = `${opts.action}:${opts.id}`
  if (opts.label) {
    b.setAttribute("aria-label", opts.label)
    if (opts.icon) b.title = opts.label // el globo solo en los botones sin texto
  }
  b.disabled = !!opts.disabled
  b.addEventListener("click", onClick)
  return b
}

function ensureHost(): { host: Host; shadow: ShadowRoot } | null {
  let host = document.getElementById(HOST_ID) as Host | null
  if (!host) {
    host = document.createElement("div") as Host
    host.id = HOST_ID
    // «open» solo en la versión de pruebas, para que Playwright pueda leerlo; la real usa «closed».
    host.__shadow = host.attachShadow({ mode: __TEST__ ? "open" : "closed" })
    ;(document.body || document.documentElement).appendChild(host)
    const keep = () => {
      if (!host!.isConnected) (document.body || document.documentElement).appendChild(host!)
    }
    const mo = new MutationObserver(keep)
    mo.observe(document, { childList: true, subtree: true })
    const timer = setInterval(keep, 1000)
    stopKeeping = () => {
      mo.disconnect()
      clearInterval(timer)
    }
  }
  const shadow = host.__shadow ?? host.shadowRoot
  return shadow ? { host, shadow } : null
}

function valueText(i: ReviewItem): string {
  if (i.state === "consentimiento" || i.state === "aceptada") return ""
  if (i.value) return clip(i.value, 80)
  return i.reason ?? ""
}

const FILE_KINDS: ReadonlySet<string> = new Set(["resume_file", "cover_letter_file"])
const ACCEPT_EXT = /\.(pdf|docx?)$/i
const MAX_UPLOAD = 10 * 1024 * 1024
let pendingFile: File | null = null

function row(i: ReviewItem, h: PanelHandlers, kind: "revisar" | "llenos" | "faltan" | "aceptar" | "aceptadas"): HTMLLIElement {
  const li = el("li", "row")
  li.dataset.fx = `row:${kind}:${i.key}`
  li.dataset.fxc = `li:${kind}:${i.key}`
  li.dataset.key = i.key
  li.dataset.state = i.state
  li.dataset.confirmed = String(i.confirmed)
  const name = i.label || "(sin etiqueta)"
  const legal = kind === "aceptar" || kind === "aceptadas"
  const short = clip(name, 60)
  const txt = el("div", "txt")

  const lbl = el("button", "lbl", legal ? "" : short)
  lbl.type = "button"
  lbl.setAttribute("aria-label", `Ir al campo: ${clip(name, 200)}`)
  lbl.addEventListener("click", () => h.goToField(i.key))
  lbl.addEventListener("mouseenter", () => h.hover(i.key))
  lbl.addEventListener("mouseleave", () => h.hover(null))
  lbl.addEventListener("focus", () => h.hover(i.key))
  lbl.addEventListener("blur", () => h.hover(null))

  if (legal) {
    // Casilla (el Checkbox de shadcn: 16 px, radio 4 px), el texto en UNA línea y una flecha que lo abre completo: la persona debe poder leerlo antes de aceptar.
    li.classList.add("legalrow")
    const on = kind === "aceptadas"
    const cb = el("button", "cb")
    cb.type = "button"
    cb.setAttribute("role", "checkbox")
    cb.setAttribute("aria-checked", String(on))
    cb.setAttribute("aria-label", `${on ? "Deshacer" : "Aceptar"}: ${clip(name, 200)}`)
    cb.dataset.action = on ? "undo" : "accept"
    cb.dataset.id = `${cb.dataset.action}:${i.key}`
    if (on) {
      const c = icon("✓")
      if (c) cb.append(c)
    }
    cb.addEventListener("click", () => (on ? h.undoAccept(i.key) : h.accept(i.key)))
    const open = expanded.has(i.key)
    const p = el("p", `legal${open ? " open" : ""}`, name)
    const more = btn("›", { action: "more", id: i.key, icon: true, label: open ? "Ocultar el texto completo" : "Leer el texto completo" }, () => (expanded.has(i.key) ? expanded.delete(i.key) : expanded.add(i.key), rerender()))
    more.classList.add("right")
    more.classList.toggle("open", open)
    more.setAttribute("aria-expanded", String(open))
    li.append(cb, p, more)
    return li
  } else {
    txt.append(lbl)
    const text = valueText(i)
    if (text) txt.append(el("p", "val", i.confirmed ? `${text} · confirmado` : text))
    else if (i.confirmed) txt.append(el("span", "tag", "Confirmado"))
    // Por qué pide revisión: la razón que dio el plan (así la persona sabe qué mirar).
    if (kind === "revisar" && i.reason && i.value) txt.append(el("p", "why", clip(i.reason, 120)))
    if (kind === "faltan" && i.state === "manual") txt.append(el("p", "val", "Desplegable especial: llénalo tú."))
  }
  li.append(txt)

  const ra = el("div", "ra")
  const ask = (k: string) => () => ((editing = k), rerender())
  const isFile = FILE_KINDS.has(i.kind)
  const pick = () =>
    btn("≡", { action: "choose", id: i.key, icon: true, label: `Elegir una opción de ${clip(name, 60)}` }, () => {
      const c = i.choice!
      const preselect = c.options.filter((o) => norm(o) === norm(i.value ?? ""))
      choosing = { key: i.key, options: c.options, multiple: c.multiple, picked: new Set(preselect), loading: !!c.lazy }
      rerender()
      if (!c.lazy) return
      void h.loadChoices(i.key).then((r) => {
        if (!choosing || choosing.key !== i.key) return
        if (!r) choosing = null // no se pudieron leer: el campo se llena a mano en la página (el panel ya lo avisó)
        else Object.assign(choosing, { options: r.options, multiple: r.multiple, loading: false })
        rerender()
      })
    })
  const download = () => btn("⤓", { action: "download", id: i.key, icon: true, label: `Descargar el archivo que se adjuntó en ${clip(name, 60)}` }, () => h.downloadFile(i.key))
  const edit = () => (!isFile && i.choice ? pick() : btn(isFile ? "⇪" : "✎", { action: "edit", id: i.key, icon: true, label: `${isFile ? "Cambiar el archivo de" : "Editar"} ${clip(name, 60)}` }, ask(i.key)))
  if (kind === "revisar") ra.append(btn("✓", { action: "confirm", id: i.key, icon: true, primary: true, label: `Aceptar el valor de ${clip(name, 60)}` }, () => h.confirm(i.key)), edit())
  else if (kind === "llenos") ra.append(...(isFile && h.canDownload(i.key) ? [download(), edit()] : [edit()]))
  else if (kind === "faltan") {
    // Un campo de elegir se resuelve con la lista de opciones; uno que no se puede leer, a mano en la página (sin campo de texto).
    if (i.choice) ra.append(pick())
    else if (i.state !== "manual") ra.append(btn("✎", { action: "edit", id: i.key, icon: true, label: `Escribir ${clip(name, 60)}` }, ask(i.key)))
  }
  if (ra.childNodes.length) li.append(ra)
  return li
}

type Kind = "revisar" | "llenos" | "faltan" | "aceptar" | "aceptadas"
type GroupAction = { text: string; id: string; label: string; onClick(): void; /** Ya se hizo: el botón queda como un círculo con ✓, inactivo. */ done?: boolean }

/** Al pulsarlo, el botón se encoge con fluidez hasta quedar un círculo con ✓ (y ya inactivo); cuando termina, se aplica la acción. */
function playAccept(b: HTMLButtonElement, then: () => void): void {
  b.disabled = true
  const w0 = b.getBoundingClientRect().width
  const size = b.getBoundingClientRect().height
  const check = icon("✓")
  if (check) b.replaceChildren(check)
  b.classList.add("done")
  if (reduced() || typeof b.animate !== "function") return then()
  const a = b.animate([{ width: `${w0}px` }, { width: `${size}px` }], { duration: 280, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" })
  a.onfinish = then
  a.oncancel = then
}

/** Qué grupos arrancan abiertos: lo que pide una decisión de la persona; el resto, plegado. */
const OPEN_BY_DEFAULT: Record<Kind, boolean> = { revisar: true, faltan: true, aceptar: false, aceptadas: false, llenos: false }
const openState = new Map<Kind, boolean>()
const isOpen = (k: Kind) => openState.get(k) ?? OPEN_BY_DEFAULT[k]
/** Una línea que dice para qué es cada grupo. */
const DESC: Record<Kind, string> = {
  revisar: "Confirma que estén bien.",
  faltan: "No tenía estos datos: escríbelos tú.",
  aceptar: "Requieren tu aceptación.",
  aceptadas: "Ya las aceptaste.",
  llenos: "Ya completados en la página.",
}
const TOGGLE_ID: Record<Kind, string> = { revisar: "toggle-revisar", faltan: "toggle-faltan", aceptar: "toggle-consents", aceptadas: "toggle-aceptadas", llenos: "toggle-filled" }

/**
 * Todos los grupos son iguales: título gris «Nombre (n)», una acción opcional y el chevron a la derecha; todos se pliegan y despliegan con movimiento.
 * El cambio se hace sobre los elementos que ya existen (sin volver a pintar el panel) para que la transición se vea.
 */
type InputSpec = { type: string; inputMode: string; /** Lo que NO se deja escribir. */ reject?: RegExp }
/** El tipo de entrada según el dato: el teclado correcto y, si hace falta, solo los caracteres que tienen sentido. */
function inputSpec(kind: string): InputSpec {
  switch (kind) {
    case "phone":
      return { type: "tel", inputMode: "tel", reject: /[^\d+\s()-]/g }
    case "phone_prefix":
      return { type: "text", inputMode: "tel", reject: /[^\d+]/g }
    case "full_name":
    case "first_name":
    case "last_name":
    case "city":
    case "country":
      return { type: "text", inputMode: "text", reject: /[^\p{L}\p{M}\s'.-]/gu }
    case "salary":
      return { type: "text", inputMode: "numeric", reject: /[^\d.,\s'-]/g }
    case "email":
      return { type: "email", inputMode: "email", reject: /\s/g }
    case "linkedin":
    case "github":
    case "twitter":
    case "website":
      return { type: "url", inputMode: "url", reject: /\s/g }
    default:
      return { type: "text", inputMode: "text" }
  }
}

/** Editar un dato: el panel se reduce a la marca, un campo grande del tipo que corresponde y los botones «Cancelar» y «Corregir». */
/** Elegir entre las opciones de un campo: radios si admite una, casillas si admite varias. Reemplaza al campo de texto, que en estos campos no sirve. */
function choiceView(i: ReviewItem, c: NonNullable<typeof choosing>, h: PanelHandlers): { body: HTMLElement; foot: HTMLElement } {
  const name = i.label || "(sin etiqueta)"
  const body = el("div", "editview")
  body.dataset.fx = "editview"
  body.append(el("p", "edlabel", clip(name, 80)))
  const cancel = () => ((choosing = null), rerender())
  const confirm = btn("Elegir", { action: "choose-save", id: i.key, primary: true, disabled: c.picked.size === 0, label: `Elegir la opción de ${clip(name, 60)}` }, () => {
    const values = [...c.picked]
    choosing = null
    h.choose(i.key, values)
  })
  if (c.loading) body.append(el("p", "l", "Leyendo las opciones…"))
  else {
    const list = el("div", "opts")
    list.setAttribute("role", c.multiple ? "group" : "radiogroup")
    list.setAttribute("aria-label", clip(name, 80))
    for (const o of c.options) {
      const row = el("label", "opt")
      const input = el("input")
      input.type = c.multiple ? "checkbox" : "radio"
      input.name = `opt:${i.key}`
      input.checked = c.picked.has(o)
      input.dataset.id = `option:${o}`
      input.addEventListener("change", () => {
        if (!c.multiple) c.picked.clear()
        if (input.checked) c.picked.add(o)
        else c.picked.delete(o)
        confirm.disabled = c.picked.size === 0
      })
      row.append(input, el("span", undefined, o))
      list.append(row)
    }
    list.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation()
        cancel()
      }
    })
    body.append(list)
  }
  const foot = el("div", "foot")
  foot.dataset.fx = "foot"
  foot.dataset.fxc = "foot"
  const fa = el("div", "fa")
  fa.dataset.fx = "fa-edit"
  fa.append(btn("Cancelar", { action: "cancel", id: i.key, label: "Cancelar la elección" }, cancel), confirm)
  foot.append(fa)
  return { body, foot }
}

function editView(i: ReviewItem, h: PanelHandlers): { body: HTMLElement; foot: HTMLElement } {
  const name = i.label || "(sin etiqueta)"
  if (FILE_KINDS.has(i.kind)) return fileEditView(i, h, name)
  const spec = inputSpec(i.kind)
  const body = el("div", "editview")
  body.dataset.fx = "editview"
  body.append(el("p", "edlabel", clip(name, 80)))
  const input = el("input", "big")
  input.type = spec.type
  input.inputMode = spec.inputMode as never
  input.value = i.value ?? ""
  input.setAttribute("aria-label", `Valor para ${clip(name, 80)}`)
  input.dataset.id = `input:${i.key}`
  input.autocomplete = "off"
  input.addEventListener("input", () => {
    if (!spec.reject) return
    const v = input.value.replace(spec.reject, "")
    if (v !== input.value) input.value = v
  })
  const cancel = () => ((editing = null), rerender())
  const save = () => {
    const v = input.value.trim()
    if (!v) return input.setAttribute("aria-invalid", "true") // vacío: se queda aquí marcado como no válido
    editing = null
    h.edit(i.key, v)
  }
  input.addEventListener("input", () => input.removeAttribute("aria-invalid"))
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ev.stopPropagation()
      cancel()
    }
    if (ev.key === "Enter") save()
  })
  body.append(input)
  const foot = el("div", "foot")
  foot.dataset.fx = "foot"
  foot.dataset.fxc = "foot"
  const fa = el("div", "fa")
  fa.dataset.fx = "fa-edit"
  fa.append(btn("Cancelar", { action: "cancel", id: i.key, label: "Cancelar la corrección" }, cancel), btn("Corregir", { action: "save", id: i.key, primary: true, label: `Corregir el valor de ${clip(name, 60)}` }, save))
  foot.append(fa)
  return { body, foot }
}

/** Cambiar un archivo: no se edita su nombre; se suelta o se elige otro. La zona es un `<label>` con el campo de archivo dentro: tocarla abre el selector sin ningún clic programado. */
function fileEditView(i: ReviewItem, h: PanelHandlers, name: string): { body: HTMLElement; foot: HTMLElement } {
  const body = el("div", "editview")
  body.dataset.fx = "editview"
  body.append(el("p", "edlabel", clip(name, 80)))
  const zone = el("label", "drop")
  const input = el("input")
  input.type = "file"
  input.accept = ".pdf,.doc,.docx"
  input.className = "sr"
  input.dataset.id = `file:${i.key}`
  input.setAttribute("aria-label", `Elegir otro archivo para ${clip(name, 80)}`)
  const ico = el("span", "dico")
  const msg = el("span", "dmsg", "Arrastra tu archivo o toca para subir")
  zone.append(input, ico, msg)
  const corregir = btn("Corregir", { action: "save", id: i.key, primary: true, label: `Adjuntar el archivo elegido para ${clip(name, 60)}`, disabled: true }, () => {
    if (!pendingFile) return
    const f = pendingFile
    pendingFile = null
    editing = null
    h.uploadFile(i.key, f)
  })
  const paint = (f: File | null, error?: string) => {
    ico.replaceChildren(...[icon(f ? "▤" : "⇪")].filter((x): x is SVGElement => x !== null))
    msg.textContent = error ?? (f ? clip(f.name, 40) : "Arrastra tu archivo o toca para subir")
    zone.toggleAttribute("data-invalid", !!error)
    zone.setAttribute("aria-invalid", String(!!error))
    corregir.disabled = !f
  }
  const choose = (f: File | undefined) => {
    if (!f) return
    if (!ACCEPT_EXT.test(f.name)) return (pendingFile = null), paint(null, "Usa un PDF, DOC o DOCX")
    if (f.size > MAX_UPLOAD) return (pendingFile = null), paint(null, "Pesa más de 10 MB")
    pendingFile = f
    paint(f)
  }
  paint(pendingFile)
  input.addEventListener("change", () => choose(input.files?.[0]))
  zone.addEventListener("dragover", (ev) => {
    ev.preventDefault()
    zone.classList.add("over")
  })
  zone.addEventListener("dragleave", () => zone.classList.remove("over"))
  zone.addEventListener("drop", (ev) => {
    ev.preventDefault()
    zone.classList.remove("over")
    choose(ev.dataTransfer?.files?.[0])
  })
  body.append(zone)
  const cancel = () => ((editing = null), (pendingFile = null), rerender())
  body.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ev.stopPropagation()
      cancel()
    }
  })
  const foot = el("div", "foot")
  foot.dataset.fx = "foot"
  foot.dataset.fxc = "foot"
  const fa = el("div", "fa")
  fa.dataset.fx = "fa-edit"
  fa.append(btn("Cancelar", { action: "cancel", id: i.key, label: "Cancelar el cambio de archivo" }, cancel), corregir)
  foot.append(fa)
  return { body, foot }
}

function section(title: string, kind: Kind, items: ReviewItem[], h: PanelHandlers, action?: GroupAction): HTMLElement | null {
  if (!items.length) return null
  const s = el("section", "sec")
  s.dataset.section = kind
  s.dataset.fx = `sec:${kind}`
  const ul = el("ul")
  ul.dataset.fxc = `ul:${kind}`
  for (const i of items) ul.append(row(i, h, kind))
  const body = el("div", isOpen(kind) ? "body open" : "body")
  const inner = el("div", "inner")
  inner.append(ul)
  body.append(inner)

  // Encabezado: título y chevron en la misma línea (centrados entre sí), una descripción de una línea debajo y, debajo de ella, la acción del grupo.
  const head = el("div", "chead")
  const label = el("h3", "sh")
  const t = el("button", "sht", title)
  t.type = "button"
  label.append(t)
  const chev = btn("▾", { action: TOGGLE_ID[kind], icon: true, label: `Mostrar u ocultar: ${title}` }, () => undefined)
  chev.classList.toggle("open", isOpen(kind))
  chev.setAttribute("aria-expanded", String(isOpen(kind)))
  const toggle = () => {
    const next = !isOpen(kind)
    openState.set(kind, next)
    body.classList.toggle("open", next)
    fold(inner, next)
    chev.classList.toggle("open", next)
    chev.setAttribute("aria-expanded", String(next))
  }
  chev.addEventListener("click", toggle)
  t.addEventListener("click", toggle)
  head.append(label)
  if (action) {
    const ab = btn(action.done ? "✓" : action.text, { action: action.done ? `${action.id}-done` : action.id, primary: true, icon: !!action.done, label: action.label, disabled: action.done }, () => undefined)
    ab.classList.add("sm")
    if (action.done) ab.classList.add("done")
    else ab.addEventListener("click", () => playAccept(ab, action.onClick))
    head.append(ab)
  }
  head.append(chev, el("p", "sd", DESC[kind]))
  s.append(head, body)
  return s
}

/** La versión reducida: marca, el titular en una línea, cuántas cosas esperan a la persona y los botones de expandir y cerrar. */
function buildMini(view: PanelView, h: PanelHandlers): HTMLElement {
  const box = el("div", "p mini")
  box.dataset.fx = "root"
  box.dataset.fxc = "root"
  box.setAttribute("role", "region")
  box.setAttribute("aria-label", "Sooosh: resumen reducido")
  const sec = sectionsOf(view.items)
  const pending = sec.revisar.length + sec.faltan.length + sec.porAceptar.length
  box.append(logoSvg(22), el("span", "mt", view.headline))
  if (pending > 0) {
    const c = el("span", "cnt", String(pending))
    c.setAttribute("aria-label", `${pending} ${pending === 1 ? "pendiente" : "pendientes"}`)
    c.title = `${pending} por revisar o completar`
    box.append(c)
  }
  else if (view.notice) {
    const c = el("span", "cnt", "!")
    c.title = view.notice
    c.setAttribute("aria-label", view.notice)
    box.append(c)
  }
  box.append(btn("⤢", { action: "expand", icon: true, label: "Expandir el resumen de Sooosh" }, () => ((collapsed = false), (morph = true), rerender())), btn("×", { action: "close", icon: true, label: "Cerrar el resumen de Sooosh" }, () => h.close()))
  return box
}

function build(view: PanelView, h: PanelHandlers): HTMLElement {
  if (collapsed && view.progress === undefined && editing === null) return buildMini(view, h)
  const box = el("div", "p")
  box.dataset.fxc = "root"
  box.setAttribute("role", "region")
  box.setAttribute("aria-label", "Sooosh: resumen del formulario")
  box.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && editing === null) h.close()
  })

  const top = el("div", "top")
  const tools = el("div", "tools")
  const loading = view.progress !== undefined
  if (loading) {
    const pct = Math.max(0, Math.min(100, Math.round(view.progress!)))
    const pc = el("span", "pct", `${pct} %`)
    pc.dataset.progress = String(pct)
    tools.append(pc)
    const bar = el("div", "bar")
    bar.setAttribute("role", "progressbar")
    bar.setAttribute("aria-valuemin", "0")
    bar.setAttribute("aria-valuemax", "100")
    bar.setAttribute("aria-valuenow", String(pct))
    const fill = el("i")
    fill.style.width = `${pct}%`
    bar.append(fill)
    box.append(bar)
  }
  // Marca arriba del titular: cuadrado oscuro con el amanecer (el logo de la app sobre fondo claro).
  // La «×» va en la misma fila que la marca, a su misma altura (centrada con el logo).
  const head = el("div", "brandrow")
  const brand = el("div", "brand")
  brand.append(logoSvg(24), el("span", undefined, "Sooosh"))
  const acts = el("div", "acts")
  acts.append(btn("⟳", { action: "rescan", icon: true, label: "Leer de nuevo la página" }, () => h.rescan()), btn("▁", { action: "collapse", icon: true, label: "Reducir el resumen de Sooosh" }, () => ((collapsed = true), (morph = true), rerender())), btn("×", { action: "close", icon: true, label: "Cerrar el resumen de Sooosh" }, () => h.close()))
  head.append(brand, acts)
  box.append(head)

  // Editando: solo se ve la marca, el campo grande y los dos botones; todo lo demás se oculta mientras tanto.
  const picking = choosing ? view.items.find((i) => i.key === choosing!.key) : undefined
  if (choosing && !picking) choosing = null
  if (picking && choosing) {
    const cv = choiceView(picking, choosing, h)
    box.append(cv.body, cv.foot)
    return box
  }
  const target = editing ? view.items.find((i) => i.key === editing) : undefined
  if (editing && !target) editing = null
  if (target) {
    const ev = editView(target, h)
    box.append(ev.body, ev.foot)
    return box
  }
  top.append(el("p", "h", view.headline), tools)
  box.append(top)

  const sum = el("div", "sum")
  const sec = sectionsOf(view.items)
  // Esas dos líneas repiten lo que ya muestran sus secciones: solo se dejan si la sección no se pinta.
  const dup = (l: string) => (l.startsWith("Casillas aceptadas:") && sec.aceptadas.length > 0) || (l.startsWith("Esperan tu aceptación:") && sec.porAceptar.length > 0)
  for (const line of view.lines.filter((l) => !dup(l))) sum.append(el("p", "l", line))
  box.append(sum)

  const s = sectionsOf(view.items)
  const r = readiness(view.items)
  const safe = view.items.filter((i) => i.state === "lleno" && !i.confirmed).length
  const n = s.porAceptar.length
  const list = el("div", "list")
  list.dataset.fxc = "list"
  const parts = [
    section("Para revisar", "revisar", s.revisar, h),
    section("Te faltan", "faltan", s.faltan, h),
    section("Casillas por aceptar", "aceptar", s.porAceptar, h, { text: n === 1 ? "Aceptar (1)" : `Aceptar todas (${n})`, id: "accept-all", label: `Aceptar ${n === 1 ? "la casilla" : `las ${n} casillas`}`, onClick: () => s.porAceptar.forEach((i) => h.accept(i.key)) }),
    section("Casillas aceptadas", "aceptadas", s.aceptadas, h, { text: "Aceptadas", id: "accepted", label: "Las casillas ya están aceptadas", onClick: () => undefined, done: true }),
    section("Llenados", "llenos", s.llenos, h, safe > 0 ? { text: `Aceptar (${safe})`, id: "confirm-safe", label: `Aceptar los ${safe} valores seguros`, onClick: () => h.confirmSafe() } : s.llenos.every((i) => i.confirmed) ? { text: "Aceptados", id: "confirm-safe", label: "Los valores ya están aceptados", onClick: () => undefined, done: true } : undefined),
  ]
  for (const p of parts) if (p) list.append(p)
  if (list.childNodes.length) box.append(list)

  // Pie a todo el ancho y sin relleno: los botones de navegación hacia el envío y, DEBAJO y centrados, los avisos (captcha, pasos, lo que falta).
  const notes: HTMLElement[] = []
  if (view.submit.captcha && !view.submit.captchaVisible) notes.push(el("p", "note", "Esta página usa un captcha invisible: puede pedirte resolverlo al enviar."))
  else if (view.submit.captcha) {
    // Un enlace que lleva hasta el captcha; la persona lo resuelve (la extensión no lo toca).
    const c = btn("⚠ Captcha: ir a resolverlo", { action: "go-captcha", label: "Ir al captcha de la página; lo resuelves tú" }, () => h.goToCaptcha())
    c.className = "lnk note"
    notes.push(c)
  }
  if (view.submit.found && view.submit.final === false) notes.push(el("p", "note", "Esta página tiene pasos: el botón que veo es «Continuar», no el envío."))
  if (view.notice) notes.push(el("p", "note", view.notice))
  if (view.link && /^https?:\/\//.test(view.link.href)) {
    const a = el("a", "lnk note", clip(view.link.label, 80))
    a.href = view.link.href
    a.target = "_blank"
    a.rel = "noopener noreferrer"
    notes.push(a)
  }
  if (view.showSend && view.submit.found && view.submit.final && !r.ready) notes.push(el("p", "warn", `Para poder enviar falta: ${clip(r.missing.join(", "), 120)}.`))

  const foot = el("div", "foot")
  foot.dataset.fx = "foot"
  foot.dataset.fxc = "foot"
  if (view.showSend && confirmingSend) {
    foot.dataset.section = "confirmar-envio"
    const q = el("div", "fn")
    q.dataset.fx = "q"
    q.append(el("p", "warn", r.pendingReview > 0 ? `¿Enviar ahora? Quedan ${r.pendingReview} ${r.pendingReview === 1 ? "campo" : "campos"} por revisar.` : "¿Enviar ahora?"))
    const fa = el("div", "fa")
    fa.dataset.fx = "fa-confirm"
    fa.append(btn("Cancelar", { action: "send-cancel" }, () => ((confirmingSend = false), rerender())), btn("Sí, enviar", { action: "send-confirm", primary: true, disabled: !r.ready }, (ev) => ((confirmingSend = false), h.send(ev))))
    foot.append(q, fa)
  } else if (view.submit.found) {
    const fa = el("div", "fa")
    fa.dataset.fx = "fa-go"
    fa.append(btn("Ir a enviar", { action: "go-submit", primary: !(view.showSend && view.submit.final), label: `Ir al botón de enviar: ${clip(view.submit.label ?? "", 40)}` }, () => h.goToSubmit()))
    if (view.showSend && view.submit.final) fa.append(btn("Enviar", { action: "send", primary: true, disabled: !r.ready }, () => ((confirmingSend = true), rerender())))
    foot.append(fa)
  }
  if (notes.length && !(view.showSend && confirmingSend)) {
    const fn = el("div", "fn")
    fn.dataset.fxc = "fn"
    notes.forEach((n, i) => (n.dataset.fx = `note:${i}`))
    fn.append(...notes)
    foot.append(fn)
  }
  if (foot.childNodes.length) box.append(foot)
  return box
}

function rerender() {
  if (last) renderPanel(last.view, last.h)
}

export function renderPanel(view: PanelView, h: PanelHandlers): void {
  last = { view, h }
  const hs = ensureHost()
  if (!hs) return
  const { shadow } = hs
  const prevList = shadow.querySelector(".list") as HTMLElement | null
  const scroll = prevList?.scrollTop ?? 0
  const focusId = (shadow.activeElement as HTMLElement | null)?.dataset?.id
  const ring = shadow.querySelector(".ring")
  const oldBox = shadow.querySelector(".p")
  const before = snapshot(oldBox)
  // Para pasar de la versión completa a la píldora (y al revés) se mide y se copia la caja vieja ANTES de quitarla de la página.
  const from = morph && oldBox instanceof HTMLElement ? { h: oldBox.getBoundingClientRect().height, radius: getComputedStyle(oldBox).borderTopLeftRadius, ghost: oldBox.cloneNode(true) as HTMLElement } : null
  shadow.replaceChildren()
  const style = document.createElement("style")
  style.textContent = CSS
  const box = build(view, h)
  shadow.append(style, box)
  if (ring) shadow.append(ring)
  const list = shadow.querySelector(".list") as HTMLElement | null
  if (list) list.scrollTop = scroll
  if (!oldBox) enter(box, 0, 10)
  else if (from) morphBox(from, box, before)
  else play(before, box)
  morph = false
  if (editing) {
    const inp = shadow.querySelector(`[data-id="input:${CSS_ESC(editing)}"]`) as HTMLInputElement | null
    inp?.focus()
    inp?.select()
  }
  if (!editing && focusId) (shadow.querySelector(`[data-id="${CSS_ESC(focusId)}"]`) as HTMLElement | null)?.focus()
}

/**
 * De la versión completa a la píldora (y al revés), con fluidez: tres cosas ocurren a la vez y se solapan.
 *  1. La caja pasa de una altura y una forma a la otra con una curva de frenado suave (el ancho no cambia; crece hacia arriba porque está anclada abajo).
 *  2. El contenido VIEJO queda como una capa encima que se desenfoca y se desvanece rápido (no desaparece de golpe).
 *  3. El contenido NUEVO entra desenfocado un instante después, cuando la caja ya casi llegó a su tamaño.
 */
function morphBox(from: { h: number; radius: string; ghost: HTMLElement }, to: HTMLElement, before: ReturnType<typeof snapshot>): void {
  const h1 = to.getBoundingClientRect().height
  const r1 = getComputedStyle(to).borderTopLeftRadius
  if (reduced() || typeof to.animate !== "function" || from.h === 0 || h1 === 0) return play(before, to)
  const EASE = "cubic-bezier(.22,1,.36,1)"
  to.animate([{ height: `${from.h}px`, borderRadius: from.radius }, { height: `${h1}px`, borderRadius: r1 }], { duration: 420, easing: EASE })
  const g = from.ghost
  for (const n of [g, ...Array.from(g.querySelectorAll<HTMLElement>("*"))]) {
    n.removeAttribute("id")
    for (const a of Array.from(n.attributes)) if (a.name.startsWith("data-")) n.removeAttribute(a.name)
  }
  g.setAttribute("aria-hidden", "true")
  Object.assign(g.style, { position: "absolute", top: "0", left: "0", right: "auto", bottom: "auto", width: "100%", height: `${from.h}px`, maxHeight: "none", border: "0", boxShadow: "none", background: "transparent", pointerEvents: "none", margin: "0" })
  to.append(g)
  const out = g.animate([{ opacity: 1, filter: "blur(0)" }, { opacity: 0, filter: "blur(8px)" }], { duration: 170, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" })
  out.onfinish = () => g.remove()
  out.oncancel = () => g.remove()
  // Lo nuevo entra cuando lo viejo ya casi se fue.
  for (const child of Array.from(to.children)) if (child !== g) enter(child as HTMLElement, 110, 6)
}

const CSS_ESC = (s: string) => s.replace(/["\\]/g, "\\$&")

/** Resalta un campo de la página con un anillo (sobre el panel, sin tocar los estilos de la página). `null` lo quita. */
export function setRing(rect: { top: number; left: number; width: number; height: number } | null): void {
  const hs = ensureHost()
  if (!hs) return
  let ring = hs.shadow.querySelector(".ring") as HTMLElement | null
  if (!rect) {
    ring?.remove()
    return
  }
  if (!ring) {
    ring = el("div", "ring")
    hs.shadow.append(ring)
  }
  const pad = 4
  Object.assign(ring.style, { top: `${rect.top - pad}px`, left: `${rect.left - pad}px`, width: `${rect.width + pad * 2}px`, height: `${rect.height + pad * 2}px` })
}

export function removePanel(): void {
  // Primero se deja de vigilar; si no, el observador que repone el panel (lo borra Greenhouse) lo volvería a colocar al cerrarlo.
  stopKeeping?.()
  stopKeeping = null
  const host = document.getElementById(HOST_ID) as Host | null
  const box = (host?.__shadow ?? host?.shadowRoot)?.querySelector<HTMLElement>(".p")
  if (host && box && !reduced() && typeof box.animate === "function") {
    // Sale con el mismo desenfoque con el que entró; el elemento se quita al terminar.
    const gone = () => host.remove()
    const a = box.animate([{ opacity: 1, transform: "none", filter: "blur(0)" }, { opacity: 0, transform: "translateY(10px)", filter: "blur(8px)" }], { duration: 200, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" })
    a.onfinish = gone
    a.oncancel = gone
  } else host?.remove()
  openState.clear()
  collapsed = false
  choosing = null
  editing = null
  pendingFile = null
  confirmingSend = false
  last = null
}
