import { DEFAULT_DESIGN, designMetrics, type AtsDesign } from "./design"
import type { AtsDoc } from "./model"

/**
 * HTML del PDF ATS. Una columna, Arial 10,5 pt, márgenes de 20 mm, texto negro sobre blanco, sin tablas, imágenes, listas con marcadores
 * gráficos, bordes ni colores (reglas ATS-F3/F4/T1–T5). Las viñetas son el carácter «•» escrito en el texto, no un marcador de lista.
 * Nota: este CSS es del documento impreso, no de la interfaz de la app.
 */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

export const ATS_PDF = { fontFamily: DEFAULT_DESIGN.font, bodyPt: DEFAULT_DESIGN.bodyPt, marginMm: DEFAULT_DESIGN.marginMm } as const

const css = (d: AtsDesign) => {
  const m = designMetrics(d)
  const tw = d.titleWeight === "semibold" ? 600 : 700
  const fallback = "serif" // todas las fuentes ofrecidas tienen serifas
  return `
@page { size: ${d.paper === "Letter" ? "Letter" : "A4"}; margin: ${d.marginMm}mm; }
* { box-sizing: border-box; }
html { color: #000; background: #fff; }
body { margin: 0; font-family: ${d.font.includes(" ") ? `"${d.font}"` : d.font}, ${fallback}; font-size: ${m.bodyPt}pt; line-height: ${d.lineHeight}; font-variant-ligatures: none; font-feature-settings: "liga" 0, "clig" 0; }
h1 { font-size: ${m.namePt}pt; line-height: 1.2; margin: 0 0 6pt; font-weight: ${tw}; }
h2 { font-size: ${m.headingPt}pt; margin: ${m.gapPt}pt 0 5pt; font-weight: ${tw}; break-after: avoid; }
p { margin: 0 0 3pt; overflow-wrap: anywhere; }
.head { font-weight: ${tw}; margin-top: 7pt; break-after: avoid; }
.bullet { padding-left: ${d.bulletIndent === "flush" ? "3.5mm" : "5mm"}; text-indent: -3.5mm; }
.nb { white-space: nowrap; }
${d.roleLine === "on" ? `.roles { margin-left: 1.5mm; padding-left: 4.5mm; border-left: 0.5pt solid #ccc; }\n.in { position: relative; }\n.dot { position: absolute; left: calc(-4.5mm - 2.75pt); top: calc(${(d.lineHeight / 2).toFixed(3)}em - 2.5pt); width: 5pt; height: 5pt; }` : ".in { margin-left: 6mm; }"}
${d.headerAlign === "center" ? ".top { text-align: center; }\n" : ""}${d.headerAlign === "center" ? "h2 { text-align: center; }\n" : ""}
.entry { break-inside: avoid; }
`
}

/** La línea de contacto solo puede saltar de línea ENTRE sus datos: una URL con guiones («github.com/ana-perez») nunca se parte en dos líneas (el lector la vería como dos textos). El texto no cambia. */
/** Punto al inicio de cada cargo agrupado: un círculo SVG (vectorial). Con fondo o con bordes redondeados el PDF lo dibujaba mal: el PDF no imprime fondos. */
const DOT = '<svg class="dot" width="5pt" height="5pt" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="#ccc"/></svg>'

function contactHtml(contact: string): string {
  return contact.split(" | ").map((x) => `<span class="nb">${esc(x)}</span>`).join(" | ")
}

export function renderAtsHtml(doc: AtsDoc, design: AtsDesign = DEFAULT_DESIGN): string {
  const block = (b: Extract<AtsDoc["sections"][number]["blocks"][number], { kind: "entry" }>) =>
    (b.indent ? '<div class="in">' + (design.roleLine === "on" ? DOT : "") : "") + `<p class="head">${esc(b.head)}</p>${b.lines.map((l) => `<p>${esc(l)}</p>`).join("")}${b.bullets.map((x) => `<p class="bullet">${design.bullet} ${esc(x)}</p>`).join("")}` + (b.indent ? "</div>" : "")
  // Los cargos sangrados de una misma empresa van juntos en un contenedor `.roles` (así la línea vertical es continua y cada cargo marca su inicio con un punto).
  const blocksHtml = (blocks: AtsDoc["sections"][number]["blocks"]) => {
    let out = ""
    let open = false
    for (const b of blocks) {
      const isRole = b.kind === "entry" && !!b.indent
      if (isRole && !open) out += '<div class="roles">'
      if (!isRole && open) out += "</div>"
      open = isRole
      out += b.kind === "para" ? `<p>${esc(b.text)}</p>` : design.keepTogether ? `<div class="entry">${block(b)}</div>` : block(b)
    }
    return out + (open ? "</div>" : "")
  }
  const body = doc.sections.map((s) => `<section><h2>${esc(s.title)}</h2>${blocksHtml(s.blocks)}</section>`).join("")
  const top = `<div class="top"><h1>${esc(doc.name)}</h1>${doc.headline ? `<p>${esc(doc.headline)}</p>` : ""}${doc.contact ? `<p>${contactHtml(doc.contact)}</p>` : ""}</div>`
  return `<!doctype html><html lang="${doc.lang}"><head><meta charset="utf-8"><title>${esc(doc.name)}</title><style>${css(design)}</style></head><body><main>${top}${body}</main></body></html>`
}
