import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { CvDesignSettings } from "@/components/settings/cv-design-settings"
import { DEFAULT_DESIGN } from "@/lib/ats/design"
import { COUNTRY_KEY, DESIGN_KEY, PAPER_AUTO_KEY, getDesign, resetDesign, setDesign, setPaperAuto } from "@/lib/ats/design-store"

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} })
})
afterEach(() => vi.unstubAllGlobals())

describe("diseño de los CV: ajustes", () => {
  it("la sección de Ajustes solo muestra «Personalizar diseño» y «Descargar»; los 11 ajustes y el diseño listo viven en el panel", () => {
    const html = renderToStaticMarkup(<CvDesignSettings />)
    expect(html).toContain("Personalizar diseño")
    expect(html).toContain("Diseño actual: Clásico")
    expect(html).not.toContain("Interlineado")
    const studio = readFileSync("components/settings/design-studio.tsx", "utf8")
    for (const l of ["Diseño", "Fuente", "Tamaño del texto", "Interlineado", "Márgenes", "Espacio entre secciones", "Títulos de sección", "Viñetas", "Tamaño de hoja", "Número de hojas", "No partir un puesto entre hojas", "Pie de página"]) expect(studio, l).toContain(`label="${l}"`)
    expect(studio).toContain("resetDesign")
  })
  it("se guarda al elegir, se valida campo por campo y se puede restablecer", () => {
    expect(getDesign()).toEqual(DEFAULT_DESIGN)
    expect(setDesign({ font: "Georgia", bodyPt: 11 })).toBe(true)
    expect(getDesign()).toMatchObject({ font: "Georgia", bodyPt: 11, marginMm: 20 })
    store.set(DESIGN_KEY, JSON.stringify({ font: "Comic Sans", paper: "Letter", marginMm: 12 })) // dato roto o manipulado
    expect(getDesign()).toEqual({ ...DEFAULT_DESIGN, paper: "Letter" })
    resetDesign()
    expect(getDesign()).toEqual(DEFAULT_DESIGN)
  })
  it("«Según tu país» resuelve el tamaño de hoja con el país del perfil, antes de pedir cualquier archivo", () => {
    store.set(COUNTRY_KEY, "MX")
    setPaperAuto(true)
    expect(store.get(PAPER_AUTO_KEY)).toBe("1")
    expect(getDesign().paper).toBe("Letter")
    store.set(COUNTRY_KEY, "ES")
    expect(getDesign().paper).toBe("A4")
    setPaperAuto(false)
    store.set(COUNTRY_KEY, "MX")
    expect(getDesign().paper).toBe("A4") // elegido a mano: A4 manda
  })
  it("todas las pantallas que generan o descargan un CV mandan el diseño elegido", () => {
    const c = readFileSync("lib/ats/client.ts", "utf8")
    expect(c.match(/design: getDesign\(\)/g)?.length).toBeGreaterThanOrEqual(4) // generate, tailor, verify, render-saved
    const r = readFileSync("app/api/ats/route.ts", "utf8")
    expect(r).toContain("parseDesign(")
    expect(readFileSync("components/settings/settings-content.tsx", "utf8")).toContain("<CvDesignSettings country={profile.country} />")
  })
})
