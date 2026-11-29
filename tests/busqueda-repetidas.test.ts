import { describe, expect, it } from "vitest"
import { collapseSimilar } from "@/lib/jobs/search"

const card = (o: Partial<{ id: string; title: string; company: string | null; country: string | null; regions: string[]; locationText: string | null }> = {}) => ({ id: "x", title: "Picker", company: "Rappi", country: "PE", regions: ["PE", "LATAM"], locationText: "PER-Lima", ...o })

describe("una sola tarjeta por vacante repetida en los resultados", () => {
  it("colapsa el mismo cargo, empresa, país y ciudad (vacantes múltiples), conservando la mejor posicionada", () => {
    const r = collapseSimilar([card({ id: "a" }), card({ id: "b" }), card({ id: "c" })])
    expect(r.map((c) => c.id)).toEqual(["a"])
  })
  it("NO colapsa el mismo cargo en otra ciudad (Madrid y Barcelona siguen separadas)", () => {
    const r = collapseSimilar([card({ id: "mad", locationText: "Madrid" }), card({ id: "bcn", locationText: "Barcelona" })])
    expect(r.map((c) => c.id)).toEqual(["mad", "bcn"])
  })
  it("NO colapsa otra empresa, otro cargo, otro país ni otras regiones", () => {
    const r = collapseSimilar([card({ id: "1" }), card({ id: "2", company: "Otra" }), card({ id: "3", title: "Repartidor" }), card({ id: "4", country: "CO", regions: ["CO", "LATAM"] }), card({ id: "5", regions: ["PE"] })])
    expect(r).toHaveLength(5)
  })
  it("ignora tildes, mayúsculas y signos al comparar", () => {
    const r = collapseSimilar([card({ id: "a", title: "Analista de Datos (Sr.)", locationText: "Bogotá" }), card({ id: "b", title: "ANALISTA DE DATOS Sr", locationText: "Bogota" })])
    expect(r.map((c) => c.id)).toEqual(["a"])
  })
  it("las remotas sin país de regiones distintas no se esconden entre sí", () => {
    const r = collapseSimilar([card({ id: "a", country: null, regions: ["LATAM"], locationText: null }), card({ id: "b", country: null, regions: ["TODAS"], locationText: null })])
    expect(r).toHaveLength(2)
  })
  it("conserva el orden y no toca una lista sin repetidas", () => {
    const xs = [card({ id: "1", title: "A" }), card({ id: "2", title: "B" }), card({ id: "3", title: "C" })]
    expect(collapseSimilar(xs).map((c) => c.id)).toEqual(["1", "2", "3"])
    expect(collapseSimilar([])).toEqual([])
  })
})
