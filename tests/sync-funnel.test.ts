import { describe, expect, it } from "vitest"
import { funnelOf } from "@/lib/sources/schedule"
import type { SyncReport } from "@/lib/sources/types"

const rep = (o: Partial<SyncReport>): SyncReport => ({ source: "x", fetched: 0, outOfRegion: 0, duplicates: 0, created: 0, updated: 0, closed: 0, ms: 0, ...o })

describe("embudo de una lectura", () => {
  it("suma los informes y conserva un ejemplo de oferta inválida", () => {
    const f = funnelOf([rep({ fetched: 100, prefiltered: 400, invalid: 2, invalidSample: "https://x/1: años", outOfRegion: 30, outOfScope: 20, duplicates: 5, created: 40, updated: 3 }), rep({ fetched: 10, created: 1 })])
    expect(f).toMatchObject({ leidas: 110, prefiltradas: 400, invalidas: 2, fueraDeRegion: 30, noTech: 20, duplicadas: 5, nuevas: 41, actualizadas: 3, cerradas: 0, ejemploInvalida: "https://x/1: años", sinClasificar: [] })
  })
  it("sin informes todo es cero", () => {
    expect(funnelOf([]).leidas).toBe(0)
  })
})
