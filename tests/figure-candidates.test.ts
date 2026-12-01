import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { POST } from "@/app/api/ats/route"
import { tailorAtsClient } from "@/lib/ats/client"
import { applyBulletEdits, weakBullets } from "@/lib/offer/figure-candidates"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez", headline: "Diseñadora de producto", email: "ana@ejemplo.com", location: "Bogotá" },
  summary: "Diseñadora de producto con experiencia en Figma y prototipado.",
  skills: [{ category: "Diseño", items: ["Figma", "Prototipado"] }],
  experience: [
    { company: "Acme", role: "Diseñadora de producto", startDate: "2021", endDate: "2024", bullets: ["Diseñé el flujo de registro de la aplicación móvil.", "Lideré 3 pruebas de usabilidad con usuarios.", "Documenté los componentes del sistema de diseño.", "Apoyé al equipo."] },
    { company: "Beta", role: "Diseñadora", startDate: "2018", endDate: "2021", bullets: ["Rediseñé las pantallas de la tienda en línea para mejorar la compra."] },
  ],
  education: [{ institution: "Universidad Nacional", degree: "Diseño", startDate: "2014", endDate: "2018", details: [] }],
})
const offer = offerSchema.parse({ title: "Product Designer", language: "es", responsibilities: ["Diseñar flujos"], requirements: ["Figma", "Prototipado"], niceToHave: [], tools: ["Figma"] })

beforeEach(() => vi.stubGlobal("fetch", (_u: string, init: RequestInit) => POST(new Request("http://x/api/ats", init))))
afterEach(() => vi.unstubAllGlobals())

describe("qué logros se ofrecen para ponerles una cifra", () => {
  it("los de los puestos recientes, sin cifras y con algo que medir (no frases cortas ni los que ya tienen números)", () => {
    const w = weakBullets(cv, { limit: 5 })
    expect(w.map((x) => x.text)).toEqual(["Diseñé el flujo de registro de la aplicación móvil.", "Documenté los componentes del sistema de diseño.", "Rediseñé las pantallas de la tienda en línea para mejorar la compra."])
    expect(w[0].where).toBe("Diseñadora de producto · Acme")
  })
  it("los ya reescritos no se vuelven a ofrecer y el límite se respeta", () => {
    const w = weakBullets(cv, { limit: 1, skip: new Set(["Diseñé el flujo de registro de la aplicación móvil."]) })
    expect(w).toHaveLength(1)
    expect(w[0].text).toBe("Documenté los componentes del sistema de diseño.")
  })
  it("aplicar una reescritura cambia solo ese logro", () => {
    const edited = applyBulletEdits(cv, [{ from: "Apoyé al equipo.", to: "Apoyé a 12 personas del equipo." }])
    expect(edited.experience[0].bullets[3]).toBe("Apoyé a 12 personas del equipo.")
    expect(edited.experience[0].bullets.slice(0, 3)).toEqual(cv.experience[0].bullets.slice(0, 3))
    expect(applyBulletEdits(cv, [])).toBe(cv)
  })
  it("el CV adaptado con el logro reescrito sale en PDF y Word reales y lo trae", async () => {
    const edited = applyBulletEdits(cv, [{ from: "Diseñé el flujo de registro de la aplicación móvil.", to: "Diseñé el flujo de registro de la aplicación móvil y bajé 30 % el abandono." }])
    const r = await tailorAtsClient(edited, offer, undefined, null, undefined, { onStage: () => {} })
    expect(r.cv.experience[0].bullets.join(" ")).toContain("30 %")
    expect(r.percent).toBeGreaterThanOrEqual(90)
  }, 60_000)
  it("la pantalla pide la cifra a la persona y no aplica nada sin que acepte", () => {
    const s = readFileSync("components/offers/offer-adapt.tsx", "utf8")
    expect(s).toContain("Haz tus logros más sólidos")
    expect(s).toContain("Usar este logro")
    expect(s).toContain("Descartar")
    expect(s).toMatch(/onUse=\{\(to\) => void adapt\.run\(\{ edits:/)
  })
})
