import { describe, expect, it } from "vitest"
import { durationText, groupRuns } from "@/lib/sources/run-log"

const row = (id: string, target: string, start: string, end: string, ok = true, fetched = 10) => ({ id, target, startedAt: `2026-12-21T${start}Z`, finishedAt: `2026-12-21T${end}Z`, ok, fetched, created: 2, updated: 3, closed: 1, error: ok ? null : "403" })

describe("registro de actualizaciones", () => {
  const names = new Map([["getonboard", "Get on Board"]])
  const runs = groupRuns([row("1", "getonboard", "03:17:00", "03:17:20"), row("2", "companies", "03:17:21", "03:25:21", false, 0), row("3", "getonboard", "06:17:00", "06:17:10")], names)
  it("agrupa por corrida, la más nueva primero", () => {
    expect(runs).toHaveLength(2)
    expect(runs[0].steps.map((s) => s.id)).toEqual(["3"])
    expect(runs[1].steps.map((s) => s.id)).toEqual(["1", "2"])
  })
  it("calcula duración, tiempo por oferta, errores y totales", () => {
    const r = runs[1]
    expect(r.ms).toBe(8 * 60_000 + 21_000)
    expect(r.failed).toBe(1)
    expect(r.ok).toBe(false)
    expect(r.created).toBe(4)
    expect(r.steps[0]).toMatchObject({ name: "Get on Board", msPerOffer: 2000 })
    expect(r.steps[1].msPerOffer).toBeNull()
  })
  it("redacta duraciones", () => {
    expect([durationText(850), durationText(12_000), durationText(200_000)]).toEqual(["850 ms", "12 s", "3 min 20 s"])
  })
})
