import { describe, expect, it } from "vitest"
import { assessGhost, isAnonymousCompany } from "@/lib/jobs/ghost"

describe("detector de ofertas fantasma", () => {
  it("una oferta normal no se marca", () => {
    expect(assessGhost({ ageDays: 3, closedCopies: 0, company: "Acme" })).toEqual({ level: "none", reasons: [] })
  })
  it("una sola señal débil no basta", () => {
    expect(assessGhost({ ageDays: 35, closedCopies: 0, company: "Acme" }).level).toBe("none")
    expect(assessGhost({ ageDays: 2, closedCopies: 1, company: "Acme" }).level).toBe("none")
    expect(assessGhost({ ageDays: 2, closedCopies: 0, company: "Importante empresa" }).level).toBe("none")
  })
  it("dos señales dan «posible» y tres o más «probable», con sus razones", () => {
    const p = assessGhost({ ageDays: 35, closedCopies: 1, company: "Acme" })
    expect(p.level).toBe("posible")
    expect(p.reasons).toHaveLength(2)
    expect(assessGhost({ ageDays: 3, closedCopies: 19, company: "Activos S.A.S" }).level).toBe("posible")
    expect(assessGhost({ ageDays: 50, closedCopies: 3, company: "Importante empresa" }).level).toBe("probable")
  })
  it("no inventa: sin fecha solo cuentan las otras señales", () => {
    expect(assessGhost({ ageDays: null, closedCopies: 0, company: null }).level).toBe("none")
  })
  it("reconoce empresas que ocultan su nombre y no confunde a las normales", () => {
    for (const c of ["Importante empresa", "importante empresa del sector", "Confidencial", "Empresa confidencial", "Anónimo"]) expect(isAnonymousCompany(c), c).toBe(true)
    for (const c of ["Acme", "Empresas Públicas de Medellín", "Gran Colombia Gold", null]) expect(isAnonymousCompany(c), String(c)).toBe(false)
  })
})
