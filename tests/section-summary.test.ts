import { describe, expect, it } from "vitest"
import { summarizeSection } from "@/lib/cv/section-summary"
import type { CV } from "@/lib/schemas/cv"

const cv = (p: Partial<CV>): Partial<CV> => p

describe("resumen de cada fila plegable de «Your resume»", () => {
  it("perfil vacío: cada fila dice qué falta y se marca vacía", () => {
    for (const id of ["datos", "contacto", "resumen", "experiencia", "educacion", "habilidades", "idiomas"]) expect(summarizeSection(id, cv({})).empty, id).toBe(true)
    expect(summarizeSection("datos", cv({})).text).toBe("Falta tu nombre")
  })
  it("cuenta lo que hay, en singular y plural", () => {
    expect(summarizeSection("datos", cv({ header: { fullName: "Ana Ruiz", headline: "Diseñadora UX", taglines: [], links: [] } as never })).text).toBe("Ana Ruiz · Diseñadora UX")
    const exp = [
      { company: "A", role: "x", groupId: "g1" },
      { company: "B", role: "y", groupId: "g1" },
      { company: "C", role: "z" },
    ] as never
    expect(summarizeSection("experiencia", cv({ experience: exp })).text).toBe("3 cargos · 2 empresas")
    expect(summarizeSection("idiomas", cv({ languages: [{ name: "Español" }] as never })).text).toBe("1 idioma")
    expect(summarizeSection("habilidades", cv({ skills: [{ items: ["a", "b"] }, { items: ["c"] }] as never })).text).toBe("3 habilidades · 2 grupos")
    expect(summarizeSection("resumen", cv({ summary: "uno dos tres" })).text).toBe("3 palabras")
  })
  it("lo opcional vacío dice «Opcional», no «Falta»", () => {
    expect(summarizeSection("proyectos", cv({})).text).toBe("Opcional")
    expect(summarizeSection("disponibilidad", cv({})).text).toBe("Opcional")
  })
})
