import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { DownloadButton } from "@/components/ats/download-button"
import { CvFileCard } from "@/components/cv/cv-file-card"
import { PageShell } from "@/components/common/page-shell"
import { ATS_FORMAT_OPTIONS, generatedFile } from "@/lib/ats/files"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")
const noop = () => {}


describe("1 · el tipo de archivo se elige con un chevron en el botón de descargar (no con un desplegable dentro de la tarjeta)", () => {
  it("la tarjeta de la versión generada es de solo lectura: sin «x» de cambiar y sin desplegable", () => {
    const html = renderToStaticMarkup(<CvFileCard file={{ name: "Ana-CV.pdf", detail: "PDF · 4 páginas", ats: null }} onChange={noop} readOnly />)
    expect(html).not.toContain('aria-label="Cambiar CV"')
    expect(html).not.toContain("select-trigger")
    expect(html).not.toContain('data-slot="attachment-actions"')
    expect(html).toContain("Ana-CV.pdf")
  })
  it("la tarjeta normal sigue con la «x» de cambiar", () => {
    const html = renderToStaticMarkup(<CvFileCard file={{ name: "Ana-CV.docx", detail: "DOCX", ats: null }} onChange={noop} />)
    expect(html).toContain('aria-label="Cambiar CV"')
  })
  it("el botón dividido: «Descargar PDF» y, pegado, un chevron con su etiqueta para elegir el tipo", () => {
    const html = renderToStaticMarkup(<DownloadButton format="pdf" label="PDF" onFormatChange={noop} onDownload={noop} />)
    expect(html).toContain("Descargar PDF")
    expect(html).toContain('aria-label="Elegir el tipo de archivo a descargar"')
    expect(html).toMatch(/rounded-r-none/) // el principal pierde el borde derecho redondo…
    expect(html).toMatch(/rounded-l-none/) // …y el chevron el izquierdo: una sola píldora
    // sin raya entre las dos mitades: ninguna lleva el borde pegado (un borde transparente dejaba ver el fondo de la página)
    expect(html).toMatch(/rounded-r-none[^"]*border-r-0|border-r-0[^"]*rounded-r-none/)
    expect(html).toMatch(/rounded-l-none[^"]*border-l-0|border-l-0[^"]*rounded-l-none/)
    expect(html).not.toMatch(/border-l-primary-foreground/)
    expect(html.indexOf("Descargar PDF")).toBeLessThan(html.indexOf("Elegir el tipo"))
    expect(renderToStaticMarkup(<DownloadButton format="docx" label="Word" onFormatChange={noop} onDownload={noop} />)).toContain("Descargar Word")
  })
  it("mientras se prepara el archivo, los dos botones se deshabilitan", () => {
    const html = renderToStaticMarkup(<DownloadButton format="pdf" label="PDF" onFormatChange={noop} onDownload={noop} downloading />)
    expect(html.match(/<button[^>]*disabled/g)).toHaveLength(2)
  })
  it("el menú ofrece PDF y Word (elegir NO descarga: solo cambia el archivo elegido) y es el DropdownMenu de shadcn", () => {
    expect(ATS_FORMAT_OPTIONS.map((o) => o.label)).toEqual(["PDF", "Word"])
    const src = read("components/ats/download-button.tsx")
    expect(src).toContain("DropdownMenuRadioGroup")
    expect(src).toContain("onValueChange={(v) => onFormatChange(v as AtsFormat)}")
    expect(src).not.toContain("onDownload()") // elegir no descarga
  })
  it("las opciones arman el nombre, la descripción y la etiqueta del archivo elegido", () => {
    const meta = { pdfName: "Ana-CV.pdf", docxName: "Ana-CV.docx", pages: 4 }
    expect(generatedFile(meta, "pdf")).toMatchObject({ name: "Ana-CV.pdf", detail: "PDF · 4 páginas", label: "PDF" })
    expect(generatedFile(meta, "docx")).toMatchObject({ name: "Ana-CV.docx", detail: "Word · Documento .docx", label: "Word" })
    expect(generatedFile({ ...meta, pages: 1 }, "pdf").detail).toBe("PDF · 1 página")
  })
  it("en la pantalla: la tarjeta va de solo lectura y el botón de descargar es el dividido", () => {
    const screen = read("components/ats/ats-screen.tsx")
    expect(screen).toMatch(/badge=\{validatedBadge\}\s*readOnly/)
    expect(screen).toContain("<DownloadButton format={format} label={picked.label} onFormatChange={setFormat}")
    expect(screen).not.toContain("format={{") // ya no hay desplegable dentro de la tarjeta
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
  it("están en ese orden, debajo de la tarjeta, y el segundo descarga el archivo elegido con el chevron", () => {
    const card = screen.indexOf("<CvFileCard\n")
    const nueva = screen.indexOf("Generar nueva versión")
    const descargar = screen.indexOf("<DownloadButton")
    expect(card).toBeGreaterThan(0)
    expect(card).toBeLessThan(nueva)
    expect(nueva).toBeLessThan(descargar)
    expect(screen).toContain("saveBlob(fresh[format].blob, fresh[format].name)")
    expect(screen).toContain("onDownload={() => void download()}")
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
    for (const t of ["Lo que cambiamos", "AtsChanges", "ats-changes"]) expect(screen, t).not.toContain(t)
    expect(screen).not.toMatch(/\bAtsResult\b|ats-result["']/) // el bloque viejo; «AtsResultStudio» (la pantalla con vista previa) es otra cosa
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
    expect(html).toMatch(/<button[^>]*>.*Volver al inicio(<\/span>)?<\/button>/)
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

describe("CompactSelect sigue siendo el desplegable de los ajustes", () => {
  it("lo usa la fila de ajustes (la tarjeta del CV ya no lleva ningún desplegable)", () => {
    expect(read("components/compact-select.tsx")).toContain('className={cn("w-36 shrink-0 pointer-coarse:h-11", className)}')
    expect(read("components/setting-select.tsx")).toContain("<CompactSelect")
    expect(read("components/cv/cv-file-card.tsx")).not.toMatch(/Select/)
  })
})
