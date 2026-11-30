import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

describe("pantalla «Optimizar para ATS» (30-nov-2026, pedido de Juan)", () => {
  const profile = read("components/steps/step-profile.tsx")
  const wizard = read("components/wizard/wizard.tsx")
  const ats = profile.slice(profile.indexOf('view === "ats" ? ('), profile.indexOf("<ValidationFlow"))

  it("reutiliza la barra superior de Ajustes y Notificaciones: StickyHeader con «volver» (ícono, ghost) y el título", () => {
    expect(ats).toContain("<StickyHeader>")
    expect(ats).toContain('aria-label="Volver"')
    expect(ats).toContain('variant="ghost" size="icon"')
    expect(ats).toContain("<ArrowLeftIcon")
    expect(ats).toContain("Optimizar para ATS</h1>")
    expect(ats).toContain('className="px-1 text-sm font-medium"') // el mismo título que Ajustes
    expect(ats).toContain("onClick={() => setView(\"hub\")}") // vuelve al menú
    expect(ats).not.toContain("Volver\n") // ya no hay un botón de texto «Volver» suelto
  })
  it("todo va centrado en el medio y se ve la tarjeta del CV del inicio (la misma, sin la línea de afinidad)", () => {
    expect(ats).toContain("flex flex-1 items-center justify-center")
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
})
