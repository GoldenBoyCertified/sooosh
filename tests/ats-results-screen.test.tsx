import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { AtsChanges } from "@/components/ats/ats-changes"
import { CvFileCard } from "@/components/cv/cv-file-card"
import { PageShell } from "@/components/common/page-shell"
import { ATS_FORMAT_OPTIONS, generatedFile } from "@/lib/ats/files"
import { changesSummary, summarizeFindings, type Finding } from "@/lib/ats/findings"
import { ATS_RULES } from "@/lib/ats/rules"
import { combineReports, type AtsReport, type VerifyView } from "@/lib/ats/verify"
import type { AtsBundle } from "@/lib/ats/client"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")
const rule = (id: string) => ATS_RULES.find((r) => r.id === id)!
const noop = () => {}

const finding = (id: string): Finding => summarizeFindings([{ ...rule(id), status: "fail" }]).fail[0]
const bundle = { pdf: { blob: new Blob(["p"]), name: "Ana-CV.pdf" }, docx: { blob: new Blob(["d"]), name: "Ana-CV.docx" }, pages: 4 } as unknown as AtsBundle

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
    expect(generatedFile(bundle, "pdf")).toMatchObject({ name: "Ana-CV.pdf", detail: "PDF · 4 páginas", label: "PDF" })
    expect(generatedFile(bundle, "docx")).toMatchObject({ name: "Ana-CV.docx", detail: "Word · Documento .docx", label: "Word" })
    expect(generatedFile({ ...bundle, pages: 1 }, "pdf").detail).toBe("PDF · 1 página")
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
    expect(screen).toContain('variant={done.view.validated ? "default" : "outline"} className={HUB_BADGE}')
    expect(screen).toContain('{done.view.validated && <CheckIcon data-icon="inline-start" />}')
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
    expect(screen).toContain("saveBlob(picked.blob, picked.name)")
    expect(screen).toContain('format={{ value: format, options: ATS_FORMAT_OPTIONS')
  })
  it("las filas de descarga de antes ya no existen", () => {
    expect(read("components/ats/ats-result.tsx")).not.toMatch(/Attachment|DownloadIcon|saveBlob/)
  })
})

describe("3 · bloques de texto quitados", () => {
  it("ya no se muestran las verificaciones por grupos, «Así te lee un ATS» ni los consejos", () => {
    const result = read("components/ats/ats-result.tsx")
    for (const t of ["Así te lee un ATS", "Consejos para tu CV", "Un lector automático recupera", "g.label", "readback", "tips"]) expect(result, t).not.toContain(t)
  })
})

describe("5 · «Lo que cambiamos»: punto por punto, en la cápsula de borde gris suave", () => {
  const original = { k: "ready" as const, findings: summarizeFindings([{ ...rule("ATS-F3"), status: "fail" }, { ...rule("ATS-S1"), status: "fail" }, { ...rule("ATS-T1"), status: "fail" }, { ...rule("ATS-F1"), status: "pass" }]) }
  const view = (failIds: string[]) => ({ findings: summarizeFindings(ATS_RULES.map((r) => ({ ...r, status: failIds.includes(r.id) ? ("fail" as const) : ("pass" as const) }))) }) as unknown as VerifyView
  it("compara por regla lo que el original no cumplía con lo que cumple la versión nueva", () => {
    const r = changesSummary([finding("ATS-F3"), finding("ATS-S1"), finding("ATS-T1")], [finding("ATS-T1")])
    expect(r.fixed.map((f) => f.id)).toEqual(["ATS-F3", "ATS-S1"])
    expect(r.pending.map((f) => f.id)).toEqual(["ATS-T1"])
  })
  it("si se corrigió todo: lo dice y cada punto lleva «Corregido»", () => {
    const html = renderToStaticMarkup(<AtsChanges original={original} view={view([])} />)
    expect(html).toContain("Lo que cambiamos")
    expect(html).toContain("Corregimos los 3 puntos de formato que tu archivo original no cumplía.")
    expect(html.match(/Corregido/g)).toHaveLength(3)
    expect(html).not.toContain("Sigue pendiente")
  })
  it("si algo sigue pendiente: lo marca primero y con su arreglo", () => {
    const html = renderToStaticMarkup(<AtsChanges original={original} view={view(["ATS-T1"])} />)
    expect(html).toContain("Corregimos 2 de los 3 puntos")
    expect(html).toContain("Sigue pendiente")
    expect(html.indexOf("Sigue pendiente")).toBeLessThan(html.indexOf("Corregido"))
    expect(html).toContain(rule("ATS-T1").fix)
  })
  it("va en la misma cápsula (borde gris suave) que «Lo que le falta a tu CV»", () => {
    const html = renderToStaticMarkup(<AtsChanges original={original} view={view([])} />)
    expect(html).toMatch(/<section aria-labelledby="ats-changes"[^>]*class="[^"]*rounded-2xl border p-4 md:p-6/)
  })
  it("sin informe del original (imagen, CV reabierto) o sin nada que corregir, no se muestra", () => {
    expect(renderToStaticMarkup(<AtsChanges original={{ k: "none" }} view={view([])} />)).toBe("")
    expect(renderToStaticMarkup(<AtsChanges original={{ k: "loading" }} view={view([])} />)).toBe("")
    expect(renderToStaticMarkup(<AtsChanges original={{ k: "ready", findings: { fail: [], ok: 5, total: 5 } }} view={view([])} />)).toBe("")
  })
  it("va DEBAJO de los botones y solo con la versión verificada", () => {
    const screen = read("components/ats/ats-screen.tsx")
    expect(screen.indexOf("Descargar {picked.label}")).toBeLessThan(screen.indexOf("<AtsChanges"))
    expect(screen).toMatch(/\{done && \(\s*<FlowBlock presence key="cambios">\s*<AtsChanges original=\{original\} view=\{done\.view\}/)
  })
  it("la verificación del PDF y del Word se une: un punto falla si falla en cualquiera", () => {
    const mk = (status: "pass" | "fail"): AtsReport => ({ percent: 90, rawPercent: 90, capped: false, label: "casi", labelText: "Casi", earned: 1, possible: 1, rules: [{ ...rule("ATS-F3"), status, detail: "" }, { ...rule("ATS-S1"), status: "pass", detail: "" }], tips: [], readRate: null, readback: [], counts: { pass: 1, fail: 0, na: 0 }, file: { format: "pdf", fileName: "a", bytes: 1, pages: 1, fonts: [], bodySize: null }, disclaimer: "d" }) as unknown as AtsReport
    const v = combineReports([mk("pass"), mk("fail")])
    expect(v.findings.fail.map((f) => f.id)).toEqual(["ATS-F3"])
    expect(v.findings.total).toBe(2) // una regla por id, no una por archivo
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
