import { describe, expect, it } from "vitest"
import { progressOf } from "@/lib/sources/progress"

describe("avance real de la corrida", () => {
  it("lee fuentes: porcentaje por fuentes hechas y nombre de la que sigue", () => {
    const p = progressOf(["a", "b", "c"], [{ key: "d", name: "Himalayas" }, { key: "e", name: "Jobicy" }])
    expect(p).toMatchObject({ running: true, done: 3, total: 5, percent: 54, label: "Leyendo Himalayas" })
  })
  it("sin fuentes pendientes está terminando, al 95 %", () => {
    expect(progressOf(["a"], [])).toMatchObject({ percent: 95, label: "Terminando: vencimiento y vectores" })
  })
  it("al empezar (nada hecho) marca 0 %, nunca más de 90 % leyendo", () => {
    expect(progressOf([], [{ key: "a", name: "Get on Board" }]).percent).toBe(0)
    expect(progressOf(["a", "b", "c", "d", "e", "f", "g", "h", "i"], [{ key: "z", name: "Z" }]).percent).toBe(81)
  })
})
