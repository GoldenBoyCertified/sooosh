import { describe, expect, it } from "vitest"
import { externalToDraft } from "@/lib/sources/normalize"
import { yearsFrom } from "@/lib/sources/sections"
import type { ExternalJob } from "@/lib/sources/types"

// Regresión 29-dic-2026: «60 años de trayectoria» o un elemento vacío en una lista hacían lanzar al esquema y se perdía el lote entero de Magneto365, Chiletrabajos y Ashby.
const job = (over: Partial<ExternalJob>): ExternalJob => ({ sourceKey: "portal:magneto", sourceName: "magneto", externalId: "1", url: "https://example.com/1", title: "Desarrollador Backend", company: "Acme", locationText: "Bogotá, Colombia", countries: ["Colombia"], description: "Buscamos desarrollador backend.\nRequisitos:\n• Node.js", ...over })

describe("datos ajenos que antes tiraban la lectura", () => {
  it("una cifra de años absurda (edad de la empresa) no es un requisito", () => {
    expect(yearsFrom(["Somos una empresa con más de 60 años de trayectoria"])).toBeUndefined()
    expect(yearsFrom(["3+ años de experiencia"])).toEqual({ min: 3 })
    expect(yearsFrom(["entre 2 y 5 años"])).toEqual({ min: 2, max: 5 })
  })
  it("externalToDraft no lanza con años > 50 ni con elementos vacíos o larguísimos", () => {
    const e = job({ description: "Más de 99 años de experiencia en el mercado.\n• " + "x".repeat(900), structured: { requirements: ["  ", "SQL", "y".repeat(500)], niceToHave: ["", "   "], responsibilities: [] } })
    const out = externalToDraft(e)
    expect(out).not.toBeNull()
    expect(out!.draft.offer.niceToHave).toEqual([])
    expect(out!.draft.offer.requirements.every((r) => r.length > 0 && r.length <= 300)).toBe(true)
    expect(out!.draft.offer.yearsExperience?.min ?? 0).toBeLessThanOrEqual(50)
  })
})
