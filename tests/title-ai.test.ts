import { describe, expect, it } from "vitest"
import { acceptTitle, suspicious } from "@/lib/enrich/title-ai"

describe("guardia anti-invención del título con IA", () => {
  it("acepta solo un recorte del original", () => {
    expect(acceptTitle("Encargado de Bodega Senior - Experiencia en SAP", "Encargado de Bodega Senior")).toBe("Encargado de Bodega Senior")
  })
  it("rechaza palabras nuevas, más largo o idéntico", () => {
    expect(acceptTitle("Encargado de Bodega - Experiencia en SAP", "Jefe de Bodega")).toBeNull()
    expect(acceptTitle("Product Designer", "Product Designer")).toBeNull()
    expect(acceptTitle("Dev", "Senior Developer")).toBeNull()
  })
  it("detecta sospechosos", () => {
    expect(suspicious("Senior Dev // Remote")).toBe(true)
    expect(suspicious("Product Designer")).toBe(false)
  })
})
