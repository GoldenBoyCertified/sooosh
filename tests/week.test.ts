import { describe, expect, it } from "vitest"
import { buildWeek, weekIsEmpty, type WeekOffer } from "@/lib/week/summary"

const now = new Date("2026-12-21T12:00:00Z")
const day = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString()
const o = (id: string, p: Partial<WeekOffer> = {}): WeekOffer => ({ id, title: `Oferta ${id}`, company: "Acme", status: "vigente", savedAt: day(-1), ...p })

describe("Tu semana", () => {
  it("separa lo que cierra pronto, lo que cerró y lo que lleva mucho guardado", () => {
    const w = buildWeek([
      o("a", { validThrough: day(2) }),
      o("b", { validThrough: day(20) }),
      o("c", { status: "finalizada", closedDetectedAt: day(-2) }),
      o("d", { status: "finalizada", closedDetectedAt: day(-30) }),
      o("e", { savedAt: day(-40) }),
    ], now)
    expect(w.closingSoon.map((x) => x.id)).toEqual(["a"])
    expect(w.closingSoon[0].days).toBe(2)
    expect(w.closedRecently.map((x) => x.id)).toEqual(["c"])
    expect(w.stale.map((x) => x.id)).toEqual(["e"])
    expect(w.savedThisWeek).toBe(4)
  })
  it("ordena por urgencia y no inventa fechas", () => {
    const w = buildWeek([o("a", { validThrough: day(5) }), o("b", { validThrough: day(1) }), o("c", { validThrough: "no es fecha" })], now)
    expect(w.closingSoon.map((x) => x.id)).toEqual(["b", "a"])
    expect(w.stale).toEqual([])
  })
  it("sin novedades queda vacía", () => {
    expect(weekIsEmpty(buildWeek([o("a")], now))).toBe(true)
    expect(weekIsEmpty(buildWeek([], now))).toBe(true)
  })
})
