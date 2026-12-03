import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { AtsHero } from "@/components/ats/ats-context"
import { AtsStages } from "@/components/ats/ats-stages"
import { atsHeroTitle } from "@/lib/ats/hero"
import { isBusy, stageLabels, VERIFY_STAGE } from "@/components/ats/use-ats-generation"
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
    expect(html.replace(/<[^>]+>/g, "")).toContain("Afinidad ATS: 94 %")
    expect(html).toContain(DISCLAIMER)
    expect(html).not.toContain("Un ATS es el programa")
    const antes = renderToStaticMarkup(<AtsHero ats={{ percent: 69 }} />)
    expect(antes.replace(/<[^>]+>/g, "")).toContain("Afinidad ATS: 69 %")
    expect(antes).toContain("Un ATS es el programa")
    expect(antes).not.toContain(DISCLAIMER)
  })
})

describe("título al terminar de generar: «Tu versión ATS está lista» con el porcentaje", () => {
  it("lo dice el título y el aviso sigue siendo la descripción", () => {
    expect(atsHeroTitle({ percent: 94 }, true)).toBe("Tu versión ATS está lista: 94 %")
    expect(atsHeroTitle({ percent: 69 })).toBe("Afinidad ATS: 69 %")
    const html = renderToStaticMarkup(<AtsHero ats={{ percent: 94 }} ready description={view.disclaimer} />)
    expect(html.replace(/<[^>]+>/g, "")).toContain("Tu versión ATS está lista: 94 %")
    expect(html).toContain(DISCLAIMER)
  })
  it("el bloque de resultados de abajo (encabezado, avisos y «Lo que cambiamos») ya no existe", () => {
    expect(() => readFileSync("components/ats/ats-result.tsx", "utf8")).toThrow()
    expect(() => readFileSync("components/ats/ats-changes.tsx", "utf8")).toThrow()
    const screen = readFileSync("components/ats/ats-screen.tsx", "utf8")
    for (const t of ["AtsChanges", "Lo que cambiamos", "Tu versión ATS está lista</p>"]) expect(screen, t).not.toContain(t)
    expect(screen).not.toMatch(/\bAtsResult\b/) // el bloque viejo; «AtsResultStudio» (la pantalla con vista previa) es otra cosa
  })
})
