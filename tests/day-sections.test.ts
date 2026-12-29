import { expect, it } from "vitest"
import { daySections } from "@/lib/jobs/day-sections"

it("los tramos son contiguos, sin huecos ni cruces", () => {
  for (const d of ["2026-12-29T15:00:00", "2026-12-28T09:00:00", "2026-12-01T00:30:00", "2026-01-01T10:00:00", "2026-03-31T23:59:00"]) {
    const s = daySections(new Date(d))
    expect(s[0].key).toBe("hoy")
    for (let i = 1; i < s.length; i++) expect(s[i].to).toBe(s[i - 1].from)
    for (const x of s) if (x.to) expect(x.from).toBeLessThan(x.to)
  }
})

it("un martes: hoy, ayer (lunes), semana pasada, este mes y mes pasado", () => {
  expect(daySections(new Date("2026-12-29T15:00:00")).map((x) => x.key)).toEqual(["hoy", "ayer", "pasada", "mes", "mespasado"])
})
