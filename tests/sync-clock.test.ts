import { describe, expect, it } from "vitest"
import { syncClock, untilText } from "@/lib/sync-clock"

const at = (h: number, m: number) => Date.UTC(2026, 11, 21, h, m)

describe("reloj de la actualización (cada 3 h, minuto 17 UTC)", () => {
  it("justo después de la corrida está actualizando", () => {
    expect(syncClock(at(3, 20)).updating).toBe(true)
    expect(syncClock(at(3, 50)).watch).toBe(true)
    expect(syncClock(at(4, 17)).watch).toBe(false)
  })
  it("pasada la corrida cuenta lo que falta hasta la siguiente", () => {
    const c = syncClock(at(4, 17)) // la siguiente es a las 06:17
    expect(c.updating).toBe(false)
    expect(untilText(c.msLeft)).toBe("en 2 h 0 min")
    expect(c.progress).toBe(33)
  })
  it("cruza la medianoche y redacta los minutos", () => {
    expect(untilText(syncClock(at(23, 55)).msLeft)).toBe("en 22 min")
    expect(untilText(30000)).toBe("en menos de 1 min")
  })
})
