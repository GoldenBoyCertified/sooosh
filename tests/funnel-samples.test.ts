import { describe, expect, it } from "vitest"
import { funnelOf } from "@/lib/sources/schedule"
import type { SyncReport } from "@/lib/sources/types"

const base = { ms: 1, fetched: 10, outOfRegion: 0, duplicates: 0, created: 0, updated: 0, closed: 0 }

describe("embudo con ejemplos de descarte", () => {
  it("junta los ejemplos de cada fuente, con su nombre, máx. 12 por motivo", () => {
    const a: SyncReport = { ...base, source: "portal:a", samples: { noTech: Array.from({ length: 10 }, (_, i) => `A${i}`) }, tooOld: 3, portuguese: 2 }
    const b: SyncReport = { ...base, source: "portal:b", samples: { noTech: ["B1", "B2", "B3", "B4"], antiguas: ["viejo"] } }
    const f = funnelOf([a, b])
    expect(f.muestras?.noTech).toHaveLength(12)
    expect(f.muestras?.noTech?.[0]).toBe("portal:a · A0")
    expect(f.muestras?.antiguas).toEqual(["portal:b · viejo"])
    expect(f.antiguas).toBe(3)
    expect(f.portugues).toBe(2)
  })
  it("sin descartes no agrega muestras", () => {
    expect(funnelOf([{ ...base, source: "x" }]).muestras).toBeUndefined()
  })
})
