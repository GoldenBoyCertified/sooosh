import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { AtsHero } from "@/components/ats/ats-context"
import { AtsResult } from "@/components/ats/ats-result"
import { AtsStages } from "@/components/ats/ats-stages"
import { isBusy, stageLabels, VERIFY_STAGE, type AtsPhase } from "@/components/ats/use-ats-generation"
import { DISCLAIMER } from "@/lib/ats/verify"
import type { AtsBundle } from "@/lib/ats/client"
import type { VerifyView } from "@/lib/ats/verify"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))

const blob = { blob: new Blob(["x"]), name: "Ana-Perez-CV.pdf" }
const bundle = { pdf: blob, docx: { blob: new Blob(["y"]), name: "Ana-Perez-CV.docx" }, pages: 2, summary: null, summaryFromCv: true, summaryReason: null, warnings: ["Aviso de prueba"], extras: null } as unknown as AtsBundle
const view: VerifyView = { percent: 94, label: "casi", labelText: "Casi: corrige estos puntos", validated: false, groups: [{ group: "archivo", label: "Archivo", status: "ok", failed: 0 }, { group: "secciones", label: "Secciones", status: "revisar", failed: 1 }], tips: [], readRate: 97, readback: [], formats: [], disclaimer: DISCLAIMER } as unknown as VerifyView

describe("pasos de la generación (arriba del título)", () => {
  it("son los de generación y, al final, la verificación; con resumen propio el segundo cambia", () => {
    const l = stageLabels(false)
    expect(l).toHaveLength(4)
    expect(l[3]).toBe("Verificando el formato")
    expect(stageLabels(true)[1]).toBe("Conservando tu resumen")
    expect(VERIFY_STAGE).toBe(3)
  })
  it("solo se ven mientras se genera o se verifica", () => {
    expect(isBusy({ k: "idle" })).toBe(false)
    expect(isBusy({ k: "working", stage: 0 })).toBe(true)
    expect(isBusy({ k: "verifying", bundle })).toBe(true)
    expect(isBusy({ k: "verified", bundle, view })).toBe(false)
    expect(renderToStaticMarkup(<AtsStages phase={{ k: "idle" }} hasSummary={false} />)).toBe("")
    const working = renderToStaticMarkup(<AtsStages phase={{ k: "working", stage: 1 }} hasSummary={false} />)
    expect(working).toContain('role="status"')
    for (const label of stageLabels(false)) expect(working).toContain(label)
    expect(working.match(/role="progressbar"/g)).toHaveLength(4) // un porcentaje por paso
  })
  it("al verificar, los pasos de generación quedan hechos (100 %) y solo corre la verificación", () => {
    const html = renderToStaticMarkup(<AtsStages phase={{ k: "verifying", bundle }} hasSummary={false} />)
    expect(html.match(/aria-valuenow="100"/g)).toHaveLength(3)
    expect(html).toContain('aria-current="step"')
  })
})

describe("título y descripción al terminar de generar", () => {
  it("con la versión generada: el mismo título con el porcentaje NUEVO y, de descripción, el aviso en vez de «qué es un ATS»", () => {
    const html = renderToStaticMarkup(<AtsHero ats={{ percent: view.percent }} description={view.disclaimer} />)
    expect(html).toContain("Afinidad ATS: 94 %")
    expect(html).toContain(DISCLAIMER)
    expect(html).not.toContain("Un ATS es el programa")
    const antes = renderToStaticMarkup(<AtsHero ats={{ percent: 69 }} />)
    expect(antes).toContain("Afinidad ATS: 69 %")
    expect(antes).toContain("Un ATS es el programa")
    expect(antes).not.toContain(DISCLAIMER)
  })
})

describe("resultado de la versión ATS", () => {
  const noop = () => {}
  it("sin generar no muestra nada", () => {
    expect(renderToStaticMarkup(<AtsResult phase={{ k: "idle" } as AtsPhase} onReverify={noop} />)).toBe("")
    expect(renderToStaticMarkup(<AtsResult phase={{ k: "working", stage: 0 } as AtsPhase} onReverify={noop} />)).toBe("")
  })
  it("verificada: los avisos, la verificación por grupos y las dos descargas; el porcentaje y el aviso ya NO van aquí (van en el título)", () => {
    const html = renderToStaticMarkup(<AtsResult phase={{ k: "verified", bundle, view }} onReverify={noop} />)
    expect(html).toContain("Tu versión ATS está lista")
    expect(html).toContain("Aviso de prueba")
    expect(html).toContain("Secciones")
    expect(html).toContain("por revisar")
    expect(html).toContain('aria-label="Descargar PDF"')
    expect(html).toContain('aria-label="Descargar Word"')
    expect(html).not.toContain("94 %")
    expect(html).not.toContain(DISCLAIMER)
    expect(html).not.toContain("Verificar de nuevo")
  })
  it("si la verificación falló (ready), quedan las descargas y se puede reintentar solo la verificación", () => {
    const html = renderToStaticMarkup(<AtsResult phase={{ k: "ready", bundle }} onReverify={noop} />)
    expect(html).toContain('aria-label="Descargar PDF"')
    expect(html).toContain("Verificar de nuevo")
  })
})
