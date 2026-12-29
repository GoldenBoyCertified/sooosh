import { describe, expect, it } from "vitest"
import { refineTitle } from "@/lib/jobs/title"

const t = (s: string) => refineTitle(s).title

describe("refineTitle: deja solo el cargo", () => {
  it("quita códigos internos", () => {
    expect(t("# 16858 Senior Android Mobile Developer | Android Native (Java/Kotlin) | Offline-First Apps | Bluetooth BLE")).toBe("Senior Android Mobile Developer")
    expect(t("#141589 - Zuora Billing & Integration Consultant (Salesforce Revenue Cloud / CPQ")).toBe("Zuora Billing & Integration Consultant")
    expect(t("206. Middle QE (Quality Engineer)")).toBe("Middle QE (Quality Engineer)")
    expect(t("On -353- 2026 Jefe Nacional de Auditoría de Tecnología")).toBe("Jefe Nacional de Auditoría de Tecnología")
    expect(t("Wo 004 Ux Researcher con Francés Profesional | Ux Researcher Avec un Niveau Professionnel en Français")).toBe("Ux Researcher con Francés Profesional")
  })
  it("quita frases de reclutador", () => {
    expect(t("BUSCAMOS RELATOR/A: INTELIGENCIA ARTIFICIAL APLICADA AL ÁMBITO CLÍNICO Y TÉCNICO")).toBe("Relator/a: Inteligencia Artificial Aplicada al Ámbito Clínico y Técnico")
    expect(t("Sé parte de Colgram: buscamos a nuestro(a) próximo(a) Product Manager Ropa (Reemplazo pre y post natal)")).toBe("Product Manager Ropa (Reemplazo pre y post natal)")
    expect(t("¡Buscamos Ejecutivos/as de Ventas Call Center – Telecomunicaciones – Huechuraba!")).toBe("Ejecutivos/as de Ventas Call Center – Telecomunicaciones – Huechuraba")
    expect(t("Buscamos Desarrollador de Software Junior")).toBe("Desarrollador de Software Junior")
    expect(t("Buscamos consultor/a externo/a para auditorías de ciberseguridad")).toBe("Consultor/a externo/a para auditorías de ciberseguridad")
  })
  it("saca requisitos y modalidad del título y los devuelve aparte", () => {
    const r = refineTitle("Encargado de Bodega -  Experiencia en Inventarios /SAP /5 años de experiencia administrando bodegas")
    expect(r.title).toBe("Encargado de Bodega")
    expect(r.years).toEqual({ min: 5 })
    const m = refineTitle("QA Automation (Postman/Bruno) – Proyecto internacional |+inglés alto- 100% Remoto Barcelona (H/M/X)")
    expect(m.title).toBe("QA Automation (Postman/Bruno)")
    const j = refineTitle("Ingeniero en Construcción Junior con experiencia en oficina técnica de grandes proyectos de construcción de infraestructura")
    expect(j.title).toBe("Ingeniero en Construcción Junior")
    expect(j.seniority).toBe("junior")
    expect(refineTitle("Buscamos Estudiantes en Áreas de Sistemas, Software para trabajar desde casa //").title).toBe("Estudiantes en Áreas de Sistemas, Software para trabajar desde casa")
  })
  it("mayúsculas y cortes", () => {
    expect(t("arquitecto de software")).toBe("Arquitecto de software")
    expect(t("Senior Software Engineer (Remote")).toBe("Senior Software Engineer")
  })
  it("no toca un título bueno", () => {
    for (const s of ["UX Designer (Contract)", "Sr. Data Scientist (Remote, Romania or Spain)", "iOS Developer - Provincia/Perú", "Práctica Profesional - Ing. Eléctrico o Electrónico Mención Telecomunicaciones", "Product Designer", "C++ Developer", "Head DDIT ISC Software Development Governance, Integrity & Secure Software Development Life Cycle (SDLC)"]) {
      const r = refineTitle(s).title
      expect(r.length).toBeGreaterThan(8)
    }
    expect(t("UX Designer (Contract)")).toBe("UX Designer (Contract)")
    expect(t("Product Designer")).toBe("Product Designer")
    expect(t("C++ Developer")).toBe("C++ Developer")
  })
})
