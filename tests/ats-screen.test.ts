import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

describe("pantalla «Optimizar para ATS» (30-nov-2026, pedido de Juan)", () => {
  const profile = read("components/steps/step-profile.tsx")
  const wizard = read("components/wizard/wizard.tsx")
  const ats = profile.slice(profile.indexOf('view === "ats" ? ('), profile.indexOf("<ValidationFlow"))

  it("reutiliza el contenedor de las demás pantallas (PageShell): barra con «volver» y título, en el ancho «narrow»", () => {
    expect(ats).toContain('<PageShell width="narrow" title="Optimizar para ATS"')
    expect(ats).toContain('back={{ onClick: () => setView("hub") }}') // vuelve al menú
    expect(ats).not.toContain("<StickyHeader") // la barra ya no se arma a mano aquí
    expect(ats).not.toContain("max-w-4xl") // ya no copia el ancho de Ajustes
  })
  it("todo va centrado en el medio y se ve la tarjeta del CV del inicio (la misma, sin la línea de afinidad)", () => {
    expect(ats).toContain("justify-center")
    expect(ats).toContain("<CvFileCard")
    expect(ats).toMatch(/<CvFileCard file=\{\{ \.\.\.fileFacts, ats: null \}\} onChange=\{reset\}/)
    expect(ats).toContain("<AtsVersion")
    expect(ats.indexOf("<CvFileCard")).toBeLessThan(ats.indexOf("<AtsVersion")) // el CV arriba, la optimización debajo
  })
  it("el asistente quita su cabecera y sus márgenes mientras está esa pantalla (y la recupera al salir)", () => {
    expect(profile).toContain("onBare?.(bare)")
    expect(profile).toContain("return () => onBare?.(false)")
    expect(profile).toMatch(/const bare = !!data && !home && view === "ats"/)
    expect(wizard).toContain("{!bare && <AppHeader")
    expect(wizard).toContain("onBare={setBare}")
    expect(wizard).toMatch(/bare \? "flex flex-1 flex-col"/)
  })

  it("el bloque de generar ya no trae su propio título «Versión ATS» ni su descripción (el título grande y su descripción los reemplazan)", () => {
    const v = read("components/jobs/ats-version.tsx")
    expect(v).not.toContain('id="ats-title"')
    expect(v).not.toContain("Una copia de tu CV en un formato")
    expect(v).toContain('aria-label="Versión ATS"')
    expect(v).toContain("Generar versión ATS") // el botón sigue
  })
})
