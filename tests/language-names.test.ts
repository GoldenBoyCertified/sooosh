import { describe, expect, it } from "vitest"
import { buildAtsDoc } from "@/lib/ats/model"
import { atsToText } from "@/lib/ats/text"
import { languagesLine } from "@/lib/cv/language-names"
import { cvSchema } from "@/lib/schemas/cv"

describe("idiomas en el idioma del documento", () => {
  const langs = [{ name: "Spanish", level: "Nativo" }, { name: "English", level: "B2" }]
  it("un CV en español dice «Español (Nativo), Inglés (B2)»; en inglés, «Spanish (Native), English (B2)»", () => {
    expect(languagesLine(langs, "es")).toBe("Español (Nativo), Inglés (B2)")
    expect(languagesLine(langs, "en")).toBe("Spanish (Native), English (B2)")
    expect(languagesLine([{ name: "ESPAÑOL", level: "native" }, { name: "inglés" }], "en")).toBe("Spanish (Native), English")
  })
  it("lo que no se reconoce queda tal cual (códigos, nombres raros)", () => {
    expect(languagesLine([{ name: "Quechua", level: "Hablado en casa" }, { name: "English", level: "C1" }], "es")).toBe("Quechua (Hablado en casa), Inglés (C1)")
  })
  it("el CV ATS en español escribe los idiomas en español aunque se guardaran en inglés", () => {
    const cv = cvSchema.parse({
      header: { fullName: "Ana Pérez", email: "ana@mail.com", location: "Bogotá, CO", headline: "Diseñadora de producto" },
      summary: "Diseñadora de producto con experiencia en productos digitales. Trabajo con equipos de desarrollo y negocio.",
      experience: [{ company: "Itti", role: "Diseñadora", startDate: "03/2021", endDate: "11/2026", bullets: ["Lideré el rediseño del checkout de la aplicación."] }],
      languages: langs,
    })
    const text = atsToText(buildAtsDoc(cv))
    expect(text).toContain("Español (Nativo), Inglés (B2)")
    expect(text).not.toContain("Spanish")
  })
})
