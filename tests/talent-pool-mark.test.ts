import { describe, expect, it } from "vitest"
import { talentPoolMark } from "@/components/jobs/tile-marks"
import { isTalentPool } from "@/lib/jobs/quality"

describe("marca «Bolsa de talento»", () => {
  it("reconoce los avisos generales de las empresas", () => {
    for (const t of ["Duckworks Talent Network", "Data Community", "Software Engineering | Talent Community", "Senior Data Engineer - (Talent Pool / Future Opportunity)", "Join Binance's Global Talent Network", "Não encontrou a sua vaga em Engenharia de Software"]) expect(isTalentPool(t), t).toBe(true)
  })
  it("no marca puestos reales, ni siquiera con palabras parecidas", () => {
    for (const t of ["Product Designer", "Community Manager", "Community Manager Senior", "Talent Acquisition Specialist", "Network Engineer", "Tech Lead", "Analista de Soporte TI"]) expect(isTalentPool(t), t).toBe(false)
  })
  it("la marca avisa sin ocultar", () => {
    expect(talentPoolMark).toMatchObject({ key: "talent-pool", label: "Bolsa de talento", tone: "neutral" })
    expect(talentPoolMark.detail).toContain("No es un puesto concreto")
  })
})
