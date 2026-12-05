import { describe, expect, it } from "vitest"
import { profileIssues } from "@/lib/cv/profile-issues"

const ok = { header: { fullName: "Ana Pérez", links: [], taglines: [] }, experience: [{ company: "Itti", role: "Diseñadora", startDate: "01/2020", endDate: "12/2021", bullets: [] }, { company: "Monchis", role: "Diseñadora", startDate: "01/2022", bullets: [] }], education: [], skills: [], languages: [], projects: [], certifications: [], volunteering: [], awards: [], publications: [] }

describe("qué impide guardar el perfil", () => {
  it("un perfil válido no tiene problemas", () => expect(profileIssues(ok)).toEqual([]))
  it("dice la sección, el puesto, el campo y el motivo, en español", () => {
    const bad = { ...ok, experience: [ok.experience[0], { ...ok.experience[1], endDate: "x".repeat(41), role: "" }] }
    const issues = profileIssues(bad)
    expect(issues.map((i) => i.label)).toEqual(expect.arrayContaining(["Experiencia 2 (Monchis) · Fin", "Experiencia 2 (Monchis) · Cargo"]))
    expect(issues.find((i) => i.path === "experience.1.endDate")?.message).toMatch(/\S/)
  })
  it("los campos de Disponibilidad también se nombran", () => {
    expect(profileIssues({ ...ok, availability: { modality: ["nube"], contract: [], schedule: [] } })[0]).toMatchObject({ path: "availability.modality.0", label: "Disponibilidad · Modalidad" })
  })
  it("sin nombre: «Datos personales · Nombre»", () => {
    expect(profileIssues({ ...ok, header: { ...ok.header, fullName: "" } }).map((i) => i.label)).toContain("Datos personales · Nombre")
  })
})
