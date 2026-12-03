import { compactionSteps, type AtsDesign } from "./design"
import { renderAtsDocx } from "./docx"
import type { AtsDoc } from "./model"
import type { Browser } from "playwright"
import { renderAtsPdf } from "./pdf"

/** Cómo quedó la paginación: cuántas hojas, qué se pidió y si cupo (con el diseño elegido o con uno más compacto dentro de lo permitido). */
export type LayoutInfo = { pages: number; target: AtsDesign["pages"]; fitted: boolean; /** hubo que compactar el diseño elegido para que cupiera */ compacted: boolean }

const TARGET = { auto: Number.POSITIVE_INFINITY, one: 1, two: 2 } as const

/**
 * El PDF y el Word de un CV, con el número de hojas que la persona pidió (1–2) o las que haga falta. Para «una sola» o «hasta dos» se prueba primero su diseño y, si no cabe, otros cada vez más compactos
 * (`compactionSteps`), siempre dentro de lo que aceptan las reglas ATS: nunca se encoge por debajo de 10 pt, interlineado 1,2 y márgenes de 1,5 cm. Si ni así cabe, se entrega el más compacto y `fitted` es false
 * para avisar. El Word usa el mismo diseño final que el PDF.
 */
export async function renderPdfFit(doc: AtsDoc, design: AtsDesign, shared?: Browser): Promise<{ pdf: Buffer; pages: number; design: AtsDesign; layout: LayoutInfo }> {
  const target = TARGET[design.pages]
  // Solo se compacta si la persona lo activó («Ajustar para que quepan las hojas»): por defecto el diseño elegido se respeta tal cual y, si no cabe, se avisa.
  const steps = Number.isFinite(target) && design.compact === "on" ? compactionSteps(design) : [design]
  let best: { pdf: Buffer; pages: number; design: AtsDesign; step: number } | null = null
  for (const [i, d] of steps.entries()) {
    const r = await renderAtsPdf(doc, d, shared)
    if (!best || r.pages < best.pages) best = { pdf: r.pdf, pages: r.pages, design: d, step: i }
    if (r.pages <= target) break
  }
  const chosen = best!
  return { pdf: chosen.pdf, pages: chosen.pages, design: chosen.design, layout: { pages: chosen.pages, target: design.pages, fitted: chosen.pages <= target, compacted: chosen.step > 0 } }
}

/** El PDF y el Word: el Word usa el mismo diseño final que el PDF. */
export async function renderAtsFiles(doc: AtsDoc, design: AtsDesign): Promise<{ pdf: Buffer; pages: number; docx: Buffer; layout: LayoutInfo }> {
  const r = await renderPdfFit(doc, design)
  return { pdf: r.pdf, pages: r.pages, docx: await renderAtsDocx(doc, r.design), layout: r.layout }
}
