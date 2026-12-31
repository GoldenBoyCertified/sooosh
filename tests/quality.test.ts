import { describe, expect, it } from "vitest"
import { safeScore, scoreJob, type QualityInput } from "@/lib/jobs/quality"

const NOW = Date.parse("2026-12-31T12:00:00Z")
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString()
const long = ["x".repeat(450)]
const buena: QualityInput = {
  title: "Product Designer", company: "Wompi", country: "CO", workMode: "remoto", employmentType: "tiempo completo", seniority: "senior", roleFamily: "diseno-digital",
  skills: ["Figma", "Design systems"], salary: { min: 1, currency: "COP", period: "mes" }, apply: { url: "https://x.co/a" },
  offer: { description: long, requirements: ["a"], responsibilities: ["b"] }, postedAt: daysAgo(3), lastSeenAt: daysAgo(0), sourceKey: "greenhouse:wompi", origin: "feed",
}

describe("puntaje de calidad (etapa sombra)", () => {
  it("una oferta completa, reciente y de la empresa saca 90 o más", () => {
    expect(scoreJob(buena, NOW).score).toBeGreaterThanOrEqual(90)
  })
  it("una oferta casi vacía saca muy poco y lo dice", () => {
    const r = scoreJob({ title: "Diseñador", company: "", offer: { description: ["Necesitamos diseñador"] }, postedAt: daysAgo(30), lastSeenAt: daysAgo(0), sourceKey: "portal:luk", origin: "feed" }, NOW)
    expect(r.score).toBeLessThan(40)
    expect(r.why.length).toBeGreaterThan(0)
  })
  it("el puntaje siempre está entre 0 y 100 y las razones son hasta tres", () => {
    const peor = scoreJob({ title: "---", company: "confidencial", offer: { description: ["TBD"] }, postedAt: daysAgo(400), lastSeenAt: daysAgo(30), sourceKey: "remote:x", origin: "feed" }, NOW)
    expect(peor.score).toBe(0)
    for (const r of [peor, scoreJob(buena, NOW)]) {
      expect(r.score).toBeGreaterThanOrEqual(0)
      expect(r.score).toBeLessThanOrEqual(100)
      expect(r.why.length).toBeLessThanOrEqual(3)
    }
  })
  it("sube con la frescura y baja con la edad (la misma oferta, distinta fecha)", () => {
    const at = (d: number) => scoreJob({ ...buena, postedAt: daysAgo(d) }, NOW).score
    expect(at(3)).toBeGreaterThan(at(30))
    expect(at(30)).toBeGreaterThan(at(60))
    expect(at(60)).toBeGreaterThan(at(120))
  })
  it("el título corto NO penaliza («UX Writer», «Tech Lead»)", () => {
    expect(scoreJob({ ...buena, title: "Tech Lead" }, NOW).score).toBe(scoreJob({ ...buena, title: "Líder técnico de plataforma" }, NOW).score)
  })
  it("una oferta de tablero de empresa con antigüedad y la fuente aún listándola no se hunde por la fecha sola", () => {
    expect(scoreJob({ ...buena, postedAt: daysAgo(120) }, NOW).score).toBeGreaterThanOrEqual(60)
  })
  it("si su fuente ya no la lista, baja; lo cargado a mano no tiene esa penalización", () => {
    const base = scoreJob(buena, NOW).score
    expect(scoreJob({ ...buena, lastSeenAt: daysAgo(10) }, NOW).score).toBeLessThan(base)
    expect(scoreJob({ ...buena, origin: "manual", sourceKey: null, lastSeenAt: daysAgo(10) }, NOW).score).toBeGreaterThanOrEqual(base - 12)
  })
  it("una bolsa de talento («Data Community», «Talent Network») queda abajo aunque tenga texto", () => {
    for (const t of ["Data Community", "Duckworks Talent Network", "Não encontrou a sua vaga em Engenharia"]) expect(scoreJob({ ...buena, title: t }, NOW).score).toBeLessThan(scoreJob(buena, NOW).score - 20)
  })
  it("una oferta de portal con empresa confidencial pero muy estructurada no cae en la franja baja", () => {
    const r = scoreJob({ title: "Software Engineer Full Stack (.NET Core / React)", company: "Empresa Confidencial", country: "CL", workMode: "hibrido", roleFamily: "desarrollo", skills: Array(11).fill("x"), offer: { description: [], requirements: Array(6).fill("a"), responsibilities: Array(6).fill("b") }, postedAt: daysAgo(30), lastSeenAt: daysAgo(0), sourceKey: "portal:trabajando", origin: "feed" }, NOW)
    expect(r.score).toBeGreaterThanOrEqual(45)
  })
  it("en un portal, no volver a verse no penaliza (solo se leen las ofertas nuevas)", () => {
    const portal = { ...buena, sourceKey: "portal:luk" }
    expect(scoreJob({ ...portal, lastSeenAt: daysAgo(20) }, NOW).score).toBe(scoreJob({ ...portal, lastSeenAt: daysAgo(0) }, NOW).score)
  })
  it("nunca lanza con datos rotos o hostiles", () => {
    const raros = [{}, { title: "" }, { title: "x", offer: null }, { title: "x", offer: { description: [null, 5, {}] } }, { title: "x", postedAt: "no es fecha" }, { title: "x", skills: [null] }, { title: "💥".repeat(5000), company: "a".repeat(100000) }] as unknown as QualityInput[]
    for (const r of raros) expect(() => safeScore(r)).not.toThrow()
    expect(safeScore(raros[4]!)?.score).toBeTypeOf("number")
  })
})
