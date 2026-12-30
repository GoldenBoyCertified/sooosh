import { describe, expect, it } from "vitest"
import { isSuspicious } from "@/lib/jobs/suspicious"

describe("descartadas sospechosas", () => {
  it("marca títulos fuera del sector que mencionan algo del sector", () => {
    for (const t of ["Analista de Sistemas Integrados", "Especialista Digital", "Coordinador de Producto Web", "Técnico Soporte TI"]) expect(isSuspicious(t), t).toBe(true)
  })
  it("no marca lo claramente ajeno", () => {
    for (const t of ["Auxiliar de bodega", "Contador público", "Diseñadora de modas", "Vendedor digital de seguros", "Enfermera"]) expect(isSuspicious(t), t).toBe(false)
  })
})
