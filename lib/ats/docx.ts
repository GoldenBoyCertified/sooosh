import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, LevelFormat, Packer, PageNumber, Paragraph, TextRun } from "docx"
import { DEFAULT_DESIGN, designMetrics, type AtsDesign } from "./design"
import { headLines, type AtsDoc } from "./model"

/**
 * Word (.docx) del CV ATS: una columna, Arial 10,5 pt, márgenes de 2 cm, sin encabezado ni pie, sin tablas, cuadros de texto ni imágenes.
 * Títulos de sección con el estilo estándar «Título 1» (texto negro, sin el azul por defecto de Word); viñetas con lista numerada real «•».
 */
export async function renderAtsDocx(doc: AtsDoc, design: AtsDesign = DEFAULT_DESIGN): Promise<Buffer> {
  const m = designMetrics(design)
  const FONT = design.font
  // Línea vertical a la izquierda de los cargos agrupados (los bordes de párrafos seguidos con el mismo borde se unen en una sola línea).
  const roleBorder = (indent?: boolean) => (indent && design.roleLine === "on" ? { left: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC", space: 8 } } : undefined)
  const HEAD_ALIGN = design.headerAlign === "center" ? AlignmentType.CENTER : AlignmentType.LEFT
  const BODY = Math.round(m.bodyPt * 2) // medios puntos
  const NAME = Math.round(m.namePt * 2)
  const HEAD = Math.round(m.headingPt * 2)
  const run = (text: string, o: { bold?: boolean; size?: number } = {}) => new TextRun({ text, bold: o.bold, size: o.size ?? BODY, font: FONT, color: "000000" })
  const body: Paragraph[] = [
    new Paragraph({ spacing: { after: 120 }, alignment: HEAD_ALIGN, children: [run(doc.name, { bold: true, size: NAME })] }),
    ...headLines(doc).map((l) => new Paragraph({ alignment: HEAD_ALIGN, children: [run(l)] })),
    ...(doc.contact ? [new Paragraph({ alignment: HEAD_ALIGN, children: [run(doc.contact)] })] : []),
  ]
  for (const s of doc.sections) {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: HEAD_ALIGN, children: [run(s.title, { bold: true, size: HEAD })] }))
    for (const b of s.blocks) {
      if (b.kind === "para") {
        body.push(new Paragraph({ spacing: b.gap ? { after: 160 } : undefined, children: b.boldPrefix && b.text.startsWith(b.boldPrefix) ? [run(b.boldPrefix, { bold: true }), run(b.text.slice(b.boldPrefix.length))] : [run(b.text)] }))
        continue
      }
      if (b.dateLine) body.push(new Paragraph({ keepNext: true, keepLines: true, spacing: { before: 120, after: 0 }, indent: b.indent ? { left: 340 } : undefined, border: roleBorder(b.indent), children: [run(b.dateLine, { bold: true })] }))
      body.push(new Paragraph({ keepNext: true, keepLines: design.keepTogether, spacing: { before: b.dateLine ? 0 : 120 }, indent: b.indent ? { left: 340 } : undefined, border: roleBorder(b.indent), children: b.boldHead && b.head.startsWith(b.boldHead) ? [run(b.boldHead, { bold: true }), run(b.head.slice(b.boldHead.length))] : [run(b.head, { bold: true })] }))
      // «No partir un puesto entre dos hojas»: cada párrafo se queda con el siguiente (menos el último del puesto).
      const rest = b.lines.length + b.bullets.length
      let n = 0
      for (const l of b.lines) body.push(new Paragraph({ indent: b.indent ? { left: 340 } : undefined, border: roleBorder(b.indent), keepNext: design.keepTogether && ++n < rest, keepLines: design.keepTogether, children: [run(l)] }))
      for (const x of b.bullets) body.push(new Paragraph({ border: roleBorder(b.indent), keepNext: design.keepTogether && ++n < rest, keepLines: design.keepTogether, numbering: { reference: b.indent ? "vinetas-in" : "vinetas", level: 0 }, children: [run(x)] }))
    }
  }
  const file = new Document({
    creator: "Sooosh",
    title: doc.name,
    styles: {
      default: { document: { run: { font: FONT, size: BODY, color: "000000" }, paragraph: { alignment: AlignmentType.LEFT, spacing: { after: 60, line: m.lineWord } } } },
      paragraphStyles: [{ id: "Heading1", name: "heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: HEAD, bold: true, color: "000000" }, paragraph: { spacing: { before: m.gapTwips, after: 100 }, keepNext: true, outlineLevel: 0 } }],
    },
    numbering: { config: [0, 340].map((extra, i) => ({ reference: i === 0 ? "vinetas" : "vinetas-in", levels: [{ level: 0, format: LevelFormat.BULLET, text: design.bullet, alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: (design.bulletIndent === "flush" ? 260 : 360) + extra, hanging: 260 } } } }] })) },
    sections: [{ properties: { page: { size: { width: m.page.widthTwips, height: m.page.heightTwips }, margin: { top: m.marginTwips, bottom: m.marginTwips, left: m.marginTwips, right: m.marginTwips } } }, children: body, ...(design.footer === "pages" ? { footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [doc.lang === "en" ? "Page " : "Página ", PageNumber.CURRENT, doc.lang === "en" ? " of " : " de ", PageNumber.TOTAL_PAGES], font: FONT, size: 20, color: "000000" })] })] }) } } : {}) }],
  })
  return Packer.toBuffer(file)
}
