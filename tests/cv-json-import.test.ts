import { describe, expect, it } from "vitest"
import { readCvJson } from "@/lib/cv/json-import"
import { SAMPLE_CV } from "@/lib/ats/sample-cv"

describe("importar un CV desde JSON", () => {
  it("lee nuestro propio formato (lo que se exporta se vuelve a importar igual)", () => {
    const r = readCvJson(JSON.stringify(SAMPLE_CV, null, 2))
    expect(r.ok && r.source).toBe("nuestro")
    expect(r.ok && r.cv).toEqual(SAMPLE_CV)
  })
  it("entiende JSON Resume", () => {
    const r = readCvJson(JSON.stringify({
      basics: { name: "Ana Pérez", label: "Diseñadora", email: "ana@mail.com", phone: "123", location: { city: "Bogotá", countryCode: "CO" }, profiles: [{ network: "LinkedIn", url: "linkedin.com/in/ana" }] },
      work: [{ name: "Alfa", position: "Diseñadora UX", startDate: "2020-01", endDate: "2022-05", highlights: ["Lideré el rediseño."] }],
      education: [{ institution: "UNAL", area: "Diseño", studyType: "Pregrado", endDate: "2019" }],
      skills: [{ name: "Diseño", keywords: ["Figma", "Research"] }],
      languages: [{ language: "Inglés", fluency: "C1" }],
    }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.source).toBe("json-resume")
    expect(r.cv.header).toMatchObject({ fullName: "Ana Pérez", headline: "Diseñadora", email: "ana@mail.com", location: "Bogotá, CO" })
    expect(r.cv.header.links[0].url).toBe("linkedin.com/in/ana")
    expect(r.cv.experience[0]).toMatchObject({ company: "Alfa", role: "Diseñadora UX", startDate: "2020-01", bullets: ["Lideré el rediseño."] })
    expect(r.cv.education[0]).toMatchObject({ institution: "UNAL", degree: "Pregrado", field: "Diseño" })
    expect(r.cv.skills[0]).toEqual({ category: "Diseño", items: ["Figma", "Research"] })
    expect(r.cv.languages[0]).toEqual({ name: "Inglés", level: "C1" })
  })
  it("entiende claves en español y avisa de lo que no ubicó", () => {
    const r = readCvJson(JSON.stringify({
      nombre: "Luis Gómez", correo: "luis@mail.com", telefono: "300", perfil: "Ingeniero de datos.",
      experiencia: [{ empresa: "Beta", cargo: "Analista", desde: "2019", hasta: "Actual", logros: ["Armé el tablero de ventas."] }],
      habilidades: { Lenguajes: ["Python", "SQL"] },
      mascota: "Rex",
    }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.cv.header.fullName).toBe("Luis Gómez")
    expect(r.cv.summary).toBe("Ingeniero de datos.")
    expect(r.cv.experience[0]).toMatchObject({ company: "Beta", role: "Analista", endDate: "Actual" })
    expect(r.cv.skills[0]).toEqual({ category: "Lenguajes", items: ["Python", "SQL"] })
    expect(r.ignored).toEqual(["mascota"])
  })
  it("no inventa: lo que no es un CV se rechaza", () => {
    expect(readCvJson("{ nada").ok).toBe(false)
    const r = readCvJson(JSON.stringify({ producto: "mesa", precio: 10 }))
    expect(r.ok === false && r.reason).toBe("no-reconocido")
  })
})
