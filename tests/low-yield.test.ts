import { describe, expect, it } from "vitest"
import { lowYieldOf } from "@/lib/sources/schedule"

describe("alerta de rendimiento de una fuente", () => {
  it("avisa cuando la última lectura cae de golpe", () => {
    expect(lowYieldOf([5, 40, 42, 38, 41, 39, 40])).toEqual({ last: 5, usual: 40 })
  })
  it("no avisa con variación normal ni con fuentes chicas ni con poco historial", () => {
    expect(lowYieldOf([30, 40, 42, 38, 41, 39])).toBeUndefined()
    expect(lowYieldOf([1, 8, 9, 10, 7, 9])).toBeUndefined()
    expect(lowYieldOf([2, 40, 41])).toBeUndefined()
  })
  it("una mediana robusta ignora una lectura rara del pasado", () => {
    expect(lowYieldOf([35, 40, 2, 41, 39, 40, 42])).toBeUndefined()
  })
})
