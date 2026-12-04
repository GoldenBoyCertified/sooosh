import { beforeEach, describe, expect, it, vi } from "vitest"

const gen = vi.fn()
vi.mock("@/lib/ai", () => ({ getProvider: () => ({ generateStructured: gen }) }))

import { applyRewrites, isGroundedRewrite, isWeakBullet, proposeRewrites, weakBullets } from "@/lib/ats/rewrites"
import { cvSchema } from "@/lib/schemas/cv"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez" },
  experience: [
    { company: "Alfa", role: "Diseñadora", startDate: "2020", bullets: ["Responsable del diseño de 3 apps de delivery.", "Lideré el rediseño del checkout."] },
  ],
})
const before = "Responsable del diseño de 3 apps de delivery."

describe("redacción con IA local", () => {
  beforeEach(() => gen.mockReset())
  it("solo marca las viñetas con fórmula débil", () => {
    expect(isWeakBullet(before)).toBe(true)
    expect(isWeakBullet("Lideré el rediseño del checkout.")).toBe(false)
    expect(weakBullets(cv)).toEqual([before])
  })
  it("acepta una propuesta que mantiene cifras y palabras", () => {
    expect(isGroundedRewrite(before, "Diseñé 3 apps de delivery.")).toBe(true)
  })
  it("rechaza cifras distintas, palabras nuevas y la misma fórmula débil", () => {
    expect(isGroundedRewrite(before, "Diseñé 5 apps de delivery.")).toBe(false)
    expect(isGroundedRewrite(before, "Diseñé 3 apps de delivery con Figma y React.")).toBe(false)
    expect(isGroundedRewrite(before, "Responsable de diseñar 3 apps de delivery.")).toBe(false)
  })
  it("propone solo lo verificado y aplica solo lo aceptado", async () => {
    gen.mockResolvedValue({ data: { bullet: "Diseñé 3 apps de delivery." } })
    const found = await proposeRewrites(cv)
    expect(found).toEqual([{ before, after: "Diseñé 3 apps de delivery." }])
    expect(applyRewrites(cv, []).experience[0].bullets[0]).toBe(before)
    expect(applyRewrites(cv, found).experience[0].bullets[0]).toBe("Diseñé 3 apps de delivery.")
    expect(applyRewrites(cv, [{ before, after: "Diseñé 9 apps de delivery." }]).experience[0].bullets[0]).toBe(before) // el servidor vuelve a verificar
  })
  it("descarta una propuesta inventada", async () => {
    gen.mockResolvedValue({ data: { bullet: "Diseñé 3 apps y aumenté las ventas un 40 %." } })
    expect(await proposeRewrites(cv)).toEqual([])
  })
})
