import { describe, expect, it } from "vitest"
import { stampDayTime, stampTime } from "@/lib/format/stamp"

describe("fecha y hora fijas (zona de Colombia)", () => {
  it("escribe lo mismo en cualquier motor", () => {
    const d = new Date("2026-12-21T20:53:07Z") // 15:53 en Bogotá (UTC-5)
    expect(stampDayTime(d)).toBe("21 dic · 15:53")
    expect(stampTime(d)).toBe("15:53:07")
  })
  it("cruza la medianoche según la zona, no la del servidor", () => {
    expect(stampDayTime(new Date("2026-12-22T03:30:00Z"))).toBe("21 dic · 22:30")
  })
})
