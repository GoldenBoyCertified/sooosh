/**
 * El resumen en pantalla (etapa 1 del plan; el panel completo con aceptar/editar/vaciar por campo es la Fase 3).
 * Vive en un Shadow DOM dentro de la página de la empresa (cuarta excepción a «solo shadcn»): colores y radio GENERADOS desde los tokens de la app
 * (`tokens.generated.ts`), solo tema oscuro, textos en español. Lo que cuenta la página (etiquetas) se pone con `textContent`, nunca como HTML.
 * Greenhouse reconstruye el documento al terminar de cargar y elimina lo que no es suyo (medido en la Fase 0): si el panel se quita, se vuelve a colocar.
 */
import { PANEL_TOKENS_CSS } from "./tokens.generated"

const HOST_ID = "sooosh-panel-host"

const CSS = `${PANEL_TOKENS_CSS}
:host{all:initial}
.p{position:fixed;right:1rem;bottom:1rem;z-index:2147483647;box-sizing:border-box;width:min(24rem,calc(100vw - 2rem));max-height:calc(100vh - 2rem);overflow:auto;display:flex;flex-direction:column;gap:.5rem;padding:1rem;border-radius:var(--radius);border:1px solid var(--border);background:var(--card);color:var(--card-foreground);font:400 .875rem/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
.h{margin:0;font-weight:500;font-size:1rem}
.l{margin:0;color:var(--muted-foreground)}
.b{align-self:flex-end;font:inherit;cursor:pointer;border:0;border-radius:.5rem;padding:.5rem 1rem;background:var(--primary);color:var(--primary-foreground)}
`

export type PanelContent = { headline: string; lines: string[] }

export function showPanel(content: PanelContent): void {
  let host = document.getElementById(HOST_ID) as (HTMLElement & { __shadow?: ShadowRoot }) | null
  if (!host) {
    host = document.createElement("div") as HTMLElement & { __shadow?: ShadowRoot }
    host.id = HOST_ID
    // «open» solo en la versión de pruebas, para que Playwright pueda leerlo; la real usa «closed».
    host.__shadow = host.attachShadow({ mode: __TEST__ ? "open" : "closed" })
    ;(document.body || document.documentElement).appendChild(host)
    const keep = () => {
      if (!host!.isConnected) (document.body || document.documentElement).appendChild(host!)
    }
    new MutationObserver(keep).observe(document, { childList: true, subtree: true })
    setInterval(keep, 1000)
  }
  const shadow = host.__shadow ?? host.shadowRoot
  if (!shadow) return
  shadow.replaceChildren()
  const style = document.createElement("style")
  style.textContent = CSS
  const box = document.createElement("div")
  box.className = "p"
  box.setAttribute("role", "status")
  const h = document.createElement("p")
  h.className = "h"
  h.textContent = content.headline
  box.append(h)
  for (const line of content.lines) {
    const p = document.createElement("p")
    p.className = "l"
    p.textContent = line
    box.append(p)
  }
  const close = document.createElement("button")
  close.className = "b"
  close.textContent = "Cerrar"
  close.addEventListener("click", () => host!.remove())
  box.append(close)
  shadow.append(style, box)
}
