import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { CvFileCard } from "@/components/cv/cv-file-card"
import { PageShell } from "@/components/common/page-shell"
import { ATS_FORMAT_OPTIONS, generatedFile } from "@/lib/ats/files"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")
const noop = () => {}


describe("1 · la tarjeta del CV con un desplegable para elegir el tipo de archivo", () => {
  it("con `format`: en el extremo derecho hay un desplegable (PDF / Word) y NO la «x» de cambiar", () => {
    const html = renderToStaticMarkup(<CvFileCard file={{ name: "Ana-CV.pdf", detail: "PDF · 4 páginas", ats: null }} onChange={noop} format={{ value: "pdf", options: ATS_FORMAT_OPTIONS, onValueChange: noop }} />)
    expect(html).toContain('aria-label="Tipo de archivo a descargar"')
    expect(html).toContain('data-slot="select-trigger"')
    expect(html).not.toContain('aria-label="Cambiar CV"')
    expect(html).toContain("Ana-CV.pdf")
  })
  it("sin `format` la tarjeta es la de siempre, con la «x» de cambiar", () => {
    const html = renderToStaticMarkup(<CvFileCard file={{ name: "Ana-CV.docx", detail: "DOCX", ats: null }} onChange={noop} />)
    expect(html).toContain('aria-label="Cambiar CV"')
    expect(html).not.toContain("select-trigger")
  })
  it("las opciones son PDF y Word, y cada una arma el nombre, la descripción y el archivo que se descarga", () => {
    expect(ATS_FORMAT_OPTIONS.map((o) => o.label)).toEqual(["PDF", "Word"])
    const meta = { pdfName: "Ana-CV.pdf", docxName: "Ana-CV.docx", pages: 4 }
    expect(generatedFile(meta, "pdf")).toMatchObject({ name: "Ana-CV.pdf", detail: "PDF · 4 páginas", label: "PDF" })
    expect(generatedFile(meta, "docx")).toMatchObject({ name: "Ana-CV.docx", detail: "Word · Documento .docx", label: "Word" })
    expect(generatedFile({ ...meta, pages: 1 }, "pdf").detail).toBe("PDF · 1 página")
  })
})

describe("4 · la etiqueta «Validado» va dentro de la tarjeta, junto al título", () => {
  it("con `badge`, el título y la etiqueta van en UNA sola fila (la etiqueta nunca baja de línea: cambiaría el alto de la tarjeta), separados por gap-x-2", () => {
    const html = renderToStaticMarkup(<CvFileCard file={{ name: "Ana-CV.pdf", detail: "PDF", ats: null }} onChange={noop} badge={<span data-testid="b">Validado</span>} />)
    const row = html.match(/<div class="([^"]*)"><span data-slot="attachment-title"[^>]*title="Ana-CV\.pdf"[^>]*>Ana-CV\.pdf<\/span><span class="shrink-0"><span data-testid="b">Validado<\/span><\/span><\/div>/)
    expect(row).not.toBeNull()
    expect(row![1]).toContain("gap-x-2")
    expect(row![1]).not.toContain("flex-wrap") // sin salto de línea
    expect(html.indexOf("Ana-CV.pdf")).toBeLessThan(html.indexOf("Validado"))
  })
  it("en la pantalla es la etiqueta blanca con el ✓ (variante por defecto) y del mismo tamaño que las demás", () => {
    const screen = read("components/ats/ats-screen.tsx")
    expect(screen).toContain('variant={view.validated ? "default" : "outline"} className={HUB_BADGE}')
    expect(screen).toContain('{view.validated && <CheckIcon data-icon="inline-start" />}')
    expect(screen).toContain("badge={validatedBadge}")
  })
})

describe("2 · dos botones debajo de la tarjeta: generar nueva versión y descargar lo elegido", () => {
  const screen = read("components/ats/ats-screen.tsx")
  it("están en ese orden, debajo de la tarjeta, y el segundo descarga el archivo elegido en el desplegable", () => {
    const card = screen.indexOf("<CvFileCard\n")
    const nueva = screen.indexOf("Generar nueva versión")
    const descargar = screen.indexOf("Descargar {picked.label}")
    expect(card).toBeGreaterThan(0)
    expect(card).toBeLessThan(nueva)
    expect(nueva).toBeLessThan(descargar)
    expect(screen).toContain("saveBlob(fresh[format].blob, fresh[format].name)")
    expect(screen).toContain('format={{ value: format, options: ATS_FORMAT_OPTIONS')
  })
  it("las filas de descarga de antes ya no existen", () => {
    expect(read("components/ats/ats-screen.tsx")).not.toMatch(/AttachmentTrigger|Descargar Word"/)
  })
})

describe("3 · bloques de texto quitados", () => {
  it("ya no se muestran las verificaciones por grupos, «Así te lee un ATS» ni los consejos", () => {
    const screen = read("components/ats/ats-screen.tsx")
    for (const t of ["Así te lee un ATS", "Consejos para tu CV", "Un lector automático recupera", "g.label", "readback", "tips"]) expect(screen, t).not.toContain(t)
  })
})

describe("5 · debajo de los botones ya no hay encabezado, avisos ni «Lo que cambiamos» (Juan, 30-nov-2026)", () => {
  it("la pantalla termina en los botones: el resto del bloque de resultados se quitó", () => {
    const screen = read("components/ats/ats-screen.tsx")
    for (const t of ["Lo que cambiamos", "AtsChanges", "AtsResult", "ats-changes", "ats-result"]) expect(screen, t).not.toContain(t)
  })
  it("si la verificación falla (ready), queda el reintento junto a los botones", () => {
    const screen = read("components/ats/ats-screen.tsx")
    expect(screen).toMatch(/\{phase\.k === "ready" && \(\s*<Button variant="ghost"[^>]*onClick=\{\(\) => reverify\(phase\.bundle\)\}>\s*Verificar de nuevo/)
  })
})

describe("6 · el botón de arriba dice «Volver al inicio»", () => {
  it("PageShell con texto: la flecha y las palabras, y el título queda solo para lectores de pantalla", () => {
    const html = renderToStaticMarkup(
      <PageShell width="narrow" title="Optimizar para ATS" back={{ onClick: noop, text: "Volver al inicio" }}>
        x
      </PageShell>,
    )
    expect(html).toMatch(/<button[^>]*>.*Volver al inicio<\/button>/)
    expect(html).toMatch(/<h1 class="[^"]*sr-only[^"]*">Optimizar para ATS<\/h1>/)
  })
  it("sin texto, las demás pantallas siguen con la flecha sola y su título visible", () => {
    const html = renderToStaticMarkup(
      <PageShell width="medium" title="Notificaciones" back={{ href: "/" }}>
        x
      </PageShell>,
    )
    expect(html).toContain('aria-label="Volver"')
    expect(html).not.toMatch(/<h1 class="[^"]*sr-only/)
  })
})

describe("el desplegable de la tarjeta es el MISMO que el del drawer (CompactSelect)", () => {
  const compact = read("components/compact-select.tsx")
  it("hay un solo sitio con la configuración (tamaño por defecto, ancho fijo, objetivo táctil de 44 px) y lo usan el drawer y la tarjeta", () => {
    expect(compact).toContain('className={cn("w-36 shrink-0 pointer-coarse:h-11", className)}')
    expect(compact).not.toContain('size="sm"')
    expect(read("components/setting-select.tsx")).toContain("<CompactSelect")
    expect(read("components/cv/cv-file-card.tsx")).toContain("<CompactSelect")
    // ni la fila de ajustes ni la tarjeta arman su propio Select
    expect(read("components/setting-select.tsx")).not.toContain("<Select ")
    expect(read("components/cv/cv-file-card.tsx")).not.toContain("<Select ")
  })
  it("en la tarjeta se ve con el mismo ancho y la misma altura que en el drawer", () => {
    const card = renderToStaticMarkup(<CvFileCard file={{ name: "a.pdf", detail: "PDF", ats: null }} onChange={noop} format={{ value: "pdf", options: ATS_FORMAT_OPTIONS, onValueChange: noop }} />)
    expect(card).toMatch(/data-slot="select-trigger"[^>]*data-size="default"[^>]*class="[^"]*w-36 shrink-0 pointer-coarse:h-11/)
  })
})
