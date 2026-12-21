import { describe, expect, it } from "vitest"
import { ageGroup } from "@/lib/jobs/age-groups"

const now = Date.UTC(2026, 11, 20, 12)
const ago = (h: number) => new Date(now - h * 3_600_000).toISOString()

describe("separadores de la lista por antigüedad", () => {
  it("agrupa en 24 horas, 7 días, 30 días y anteriores", () => {
    expect(ageGroup(ago(3), now)).toBe("Últimas 24 horas")
    expect(ageGroup(ago(30), now)).toBe("Últimos 7 días")
    expect(ageGroup(ago(24 * 10), now)).toBe("Últimos 30 días")
    expect(ageGroup(ago(24 * 90), now)).toBe("Anteriores")
    expect(ageGroup(null, now)).toBe("Anteriores")
  })
})
