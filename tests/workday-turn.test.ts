import { describe, expect, it } from "vitest"
import { TARGETS } from "@/lib/sources/schedule"
import { passesCompanyFilter } from "@/lib/sources/sync"

/** Workday limita (429) las direcciones de GitHub: tiene su propio turno, solo desde el Mac, y «Empresas» ya no espera por él (31-dic-2026). */
describe("turno propio de Workday", () => {
  it("el filtro deja pasar solo lo pedido", () => {
    expect(passesCompanyFilter("workday", {})).toBe(true)
    expect(passesCompanyFilter("workday", { exclude: ["workday"] })).toBe(false)
    expect(passesCompanyFilter("greenhouse", { exclude: ["workday"] })).toBe(true)
    expect(passesCompanyFilter("workday", { only: ["workday"] })).toBe(true)
    expect(passesCompanyFilter("lever", { only: ["workday"] })).toBe(false)
  })
  it("Workday es una fuente solo del Mac y «Empresas» es de la nube", () => {
    expect(TARGETS.find((t) => t.id === "workday")?.runner).toBe("home")
    expect(TARGETS.find((t) => t.id === "companies")?.runner).toBeUndefined()
  })
})
