/**
 * Microinteracciones del panel: todo lo que ENTRA o SALE del componente lo hace con movimiento + desenfoque (opacidad, un desplazamiento corto y blur).
 * Es la API nativa del navegador (`element.animate`): el panel no puede importar `motion`. Con «reducir movimiento» no se anima nada.
 * El panel se vuelve a pintar entero con cada cambio, así que aquí se COMPARAN la foto de antes y el árbol nuevo:
 *   - lo que aparece (clave `data-fx` nueva) entra con un fundido desenfocado;
 *   - lo que desaparece vuelve a ponerse un instante como «fantasma» (sin atributos de datos, inerte) y se encoge desenfocándose.
 * `data-fx` marca lo animable; `data-fxc` marca el contenedor donde un fantasma se reinserta.
 */
const EASE = "cubic-bezier(.2,.8,.2,1)"
const IN_MS = 240
const OUT_MS = 200
const STAGGER_MS = 35

export const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
const can = (e: Element) => typeof (e as HTMLElement).animate === "function" && !reduced()

const hiddenByFold = (e: Element) => e.closest(".body:not(.open)") !== null
const outerFx = (e: Element) => e.parentElement?.closest("[data-fx]")?.getAttribute("data-fx") ?? null
const parentC = (e: Element) => e.parentElement?.closest("[data-fxc]")?.getAttribute("data-fxc") ?? null

type Entry = { key: string; outer: string | null; parent: string | null; index: number; height: number; hidden: boolean; node: HTMLElement }

/** La foto de lo animable que hay ahora, para compararla con lo que se pinte después. */
export function snapshot(root: ParentNode | null): Entry[] {
  if (!root) return []
  return Array.from(root.querySelectorAll<HTMLElement>("[data-fx]")).map((e) => ({
    key: e.dataset.fx!,
    outer: outerFx(e),
    parent: parentC(e),
    index: e.parentElement ? Array.from(e.parentElement.children).indexOf(e) : 0,
    height: e.getBoundingClientRect().height,
    hidden: hiddenByFold(e),
    node: e.cloneNode(true) as HTMLElement,
  }))
}

/** Entrada: fundido desde el desenfoque con un pequeño desplazamiento hacia arriba. */
export function enter(e: HTMLElement, delay = 0, rise = 6): void {
  if (!can(e)) return
  e.animate([{ opacity: 0, transform: `translateY(${rise}px)`, filter: "blur(6px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: IN_MS, delay, easing: EASE, fill: "backwards" })
}

/** Salida de un fantasma: se desenfoca, se desvanece y se encoge hasta desaparecer. */
function leave(g: HTMLElement, height: number): void {
  const a = g.animate(
    [
      { opacity: 1, filter: "blur(0)", height: `${height}px` },
      { opacity: 0, filter: "blur(6px)", height: "0px", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px", marginBottom: "0px" },
    ],
    { duration: OUT_MS, easing: EASE, fill: "forwards" },
  )
  a.onfinish = () => g.remove()
  a.oncancel = () => g.remove()
}

/** Compara la foto de antes con el árbol nuevo y anima lo que entró y lo que salió. */
export function play(before: Entry[], root: ParentNode): void {
  if (reduced()) return
  const now = Array.from(root.querySelectorAll<HTMLElement>("[data-fx]"))
  const beforeKeys = new Set(before.map((b) => b.key))
  const nowKeys = new Set(now.map((n) => n.dataset.fx!))
  // Entradas (lo nuevo cuyo contenedor ya estaba: si entra una sección entera, sus filas no se animan aparte).
  let k = 0
  for (const n of now) {
    if (beforeKeys.has(n.dataset.fx!)) continue
    const o = outerFx(n)
    if (o && !beforeKeys.has(o)) continue
    if (hiddenByFold(n)) continue
    enter(n, Math.min(k++, 6) * STAGGER_MS)
  }
  // Salidas.
  const gone = new Set(before.filter((b) => !nowKeys.has(b.key)).map((b) => b.key))
  for (const b of before) {
    if (nowKeys.has(b.key) || b.hidden || (b.outer && gone.has(b.outer))) continue
    const host = b.parent ? root.querySelector<HTMLElement>(`[data-fxc="${b.parent.replace(/["\\]/g, "\\$&")}"]`) : null
    if (!host) continue
    const g = document.createElement("div")
    g.className = `${b.node.className} ghost`
    g.setAttribute("aria-hidden", "true")
    g.append(...Array.from(b.node.childNodes).map((c) => c.cloneNode(true)))
    // Inerte: sin los atributos con los que se buscan filas, botones y secciones.
    g.querySelectorAll("[data-section],[data-key],[data-action],[data-id],[data-fx],[data-fxc]").forEach((x) => ["data-section", "data-key", "data-action", "data-id", "data-fx", "data-fxc"].forEach((a) => x.removeAttribute(a)))
    g.style.overflow = "hidden"
    g.style.pointerEvents = "none"
    host.insertBefore(g, host.children[Math.min(b.index, host.children.length)] ?? null)
    leave(g, b.height)
  }
}

/** El contenido de un grupo al plegarse o desplegarse: fundido con desenfoque. */
export function fold(inner: HTMLElement, open: boolean): void {
  if (!can(inner)) return
  const shown = { opacity: 1, filter: "blur(0)" }
  const hidden = { opacity: 0, filter: "blur(4px)" }
  inner.animate(open ? [hidden, shown] : [shown, hidden], { duration: IN_MS, easing: EASE, fill: "none" })
}
