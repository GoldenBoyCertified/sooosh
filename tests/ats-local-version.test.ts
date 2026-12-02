import { DEFAULT_DESIGN } from "@/lib/ats/design"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { cvStamp, designStamp, isLocalCurrent, parseLocalVersion, type LocalAtsVersion } from "@/lib/ats/local-version"
import { getSearchProfile, setAtsVersion, setSearchProfile, SEARCH_PROFILE_KEY } from "@/lib/profile/search-profile"
import { cvSchema } from "@/lib/schemas/cv"

const mk = (name: string) => cvSchema.parse({ header: { fullName: name }, experience: [], skills: [{ items: ["Figma"] }] })
const version = (cv = mk("Ana")): LocalAtsVersion => ({
  generatedAt: "2026-11-30T20:00:00.000Z",
  cvStamp: cvStamp(cv),
  pdf: { name: "Ana.pdf", base64: "UERG" },
  docx: { name: "Ana.docx", base64: "RE9DWA==" },
  pages: 2,
  view: { percent: 97, label: "listo", labelText: "Listo", disclaimer: "x", missing: [] } as unknown as LocalAtsVersion["view"],
})

describe("la última versión ATS se guarda en el navegador (sirve aunque el CV no esté validado)", () => {
  const mem = new Map<string, string>()
  beforeEach(() => {
    mem.clear()
    vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) })
    vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} })
    vi.stubGlobal("Event", class {})
  })
  afterEach(() => vi.unstubAllGlobals())

  it("sobrevive a recargar: se guarda en el perfil y se lee igual", () => {
    setSearchProfile(mk("Ana"), "f1")
    expect(setAtsVersion(version())).toBe(true)
    expect(getSearchProfile()!.atsVersion).toMatchObject({ pages: 2, view: { percent: 97 } })
  })
  it("sin perfil no guarda nada; con null se borra", () => {
    expect(setAtsVersion(version())).toBe(false)
    setSearchProfile(mk("Ana"), "f1")
    setAtsVersion(version())
    setAtsVersion(null)
    expect(getSearchProfile()!.atsVersion).toBeUndefined()
  })
  it("solo vale para el MISMO CV: si el CV cambia, la huella cambia y la versión se descarta", () => {
    const v = { ...version(mk("Ana")), designStamp: designStamp(DEFAULT_DESIGN) }
    expect(isLocalCurrent(v, mk("Ana"), DEFAULT_DESIGN)).toBe(true)
    expect(isLocalCurrent(v, mk("Ana María"), DEFAULT_DESIGN)).toBe(false)
    expect(isLocalCurrent(undefined, mk("Ana"), DEFAULT_DESIGN)).toBe(false)
  })
  it("y para el MISMO diseño: cambiar la fuente, el tamaño u otro ajuste (o ser anterior a que se guardara el diseño) la descarta, para no seguir viendo el diseño viejo", () => {
    const v = { ...version(mk("Ana")), designStamp: designStamp(DEFAULT_DESIGN) }
    expect(isLocalCurrent(v, mk("Ana"), { ...DEFAULT_DESIGN, font: "Georgia" })).toBe(false)
    expect(isLocalCurrent(v, mk("Ana"), { ...DEFAULT_DESIGN, bodyPt: 12 })).toBe(false)
    expect(isLocalCurrent(v, mk("Ana"), { ...DEFAULT_DESIGN, footer: "pages" })).toBe(false)
    expect(isLocalCurrent(version(mk("Ana")), mk("Ana"), DEFAULT_DESIGN)).toBe(false) // guardada sin huella de diseño (versión anterior)
  })
  it("un dato roto se ignora en vez de romper la pantalla", () => {
    expect(parseLocalVersion({ generatedAt: "x" })).toBeUndefined()
    expect(parseLocalVersion(null)).toBeUndefined()
    expect(parseLocalVersion(version())).toBeDefined()
    setSearchProfile(mk("Ana"), "f1")
    const raw = JSON.parse(mem.get(SEARCH_PROFILE_KEY)!)
    mem.set(SEARCH_PROFILE_KEY, JSON.stringify({ ...raw, atsVersion: { basura: true } }))
    expect(getSearchProfile()!.atsVersion).toBeUndefined()
  })
})

describe("la pantalla y el menú usan esa versión", () => {
  const read = (p: string) => readFileSync(p, "utf8")
  it("al generar se guarda; al entrar arranca mostrándola sin pedir nada al servidor", () => {
    const hook = read("components/ats/use-ats-generation.ts")
    expect(hook).toContain("setAtsVersion({")
    expect(hook).toContain('if (localVersion) return { k: "verified"')
    expect(hook).toContain("!cvValidatedAt || localVersion")
  })
  it("el menú muestra la afinidad de la versión generada y la vista se recuerda al recargar", () => {
    const s = read("components/steps/step-profile.tsx")
    expect(s).toContain("isLocalCurrent(saved?.atsVersion, data.cv, design)")
    expect(s).toContain("currentVersion.view.percent")
    expect(s).toContain("sessionStorage.getItem(VIEW_KEY)")
    expect(s).toContain("localVersion={currentVersion}")
  })
})
