import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

describe("pantalla «Optimizar para ATS» (30-nov-2026, pedido de Juan)", () => {
  const profile = read("components/steps/step-profile.tsx")
  const wizard = read("components/wizard/wizard.tsx")
  const screen = read("components/ats/ats-screen.tsx")
  const hook = read("components/ats/use-ats-generation.ts")

  it("reutiliza el contenedor de las demás pantallas (PageShell): barra con «volver» y título, en el ancho «narrow», todo centrado", () => {
    expect(profile).toContain("<AtsScreen")
    expect(screen).toContain('<PageShell width="narrow" title="Optimizar para ATS"')
    expect(screen).toContain("back={{ onClick: onBack }}")
    expect(screen).toContain("justify-center")
    expect(screen).not.toContain("<StickyHeader")
    expect(screen).not.toContain("max-w-4xl")
  })
  it("se ve la tarjeta del CV del inicio (la misma, sin la línea de afinidad)", () => {
    expect(screen).toMatch(/<CvFileCard file=\{\{ \.\.\.cvFile, ats: null \}\} onChange=\{onChangeFile\}/)
  })
  it("1 · «Lo que le falta a tu CV» desaparece al generar, hacia abajo y con desenfoque, con la microinteracción que ya existía (BlurReveal)", () => {
    expect(screen).toContain('import { BlurReveal } from "@/components/motion/blur-reveal"')
    expect(screen).toMatch(/<BlurReveal show=\{phase\.k === "idle" \|\| phase\.k === "error"\}>\s*<AtsContext/)
    const reveal = read("components/motion/blur-reveal.tsx")
    expect(reveal).toMatch(/exit=\{\{ opacity: 0, y: MOTION\.offset, filter:/) // sale hacia abajo (+y) y desenfocado
  })
  it("2 · los pasos del proceso aparecen ARRIBA del título", () => {
    const stages = screen.indexOf("<AtsStages")
    const hero = screen.indexOf("<AtsHero")
    expect(stages).toBeGreaterThan(0)
    expect(stages).toBeLessThan(hero)
    expect(screen).toMatch(/<Reveal show=\{busy\}>\s*<AtsStages/)
  })
  it("3 · el botón «Cancelar» (peligro) ocupa el mismo sitio que «Generar versión ATS», con cambio animado", () => {
    expect(screen).toContain('variant="destructive" onClick={cancel}')
    expect(screen).toContain("Generar versión ATS")
    // un solo `SwapText` envuelve a los dos botones, así comparten posición
    const swap = screen.slice(screen.indexOf("<SwapText id={busy"), screen.indexOf("</SwapText>", screen.indexOf("<SwapText id={busy")))
    expect(swap).toContain("Cancelar")
    expect(swap).toContain("Generar versión ATS")
    expect(hook).toContain("const cancel = useCallback(")
    expect(hook).toContain("abort.current?.abort()")
    expect(hook).toMatch(/cancel = useCallback\(\(\) => \{\s*abort\.current\?\.abort\(\)\s*setPhase\(\{ k: "idle" \}\)/)
  })
  it("4 · al terminar: el mismo título con la afinidad NUEVA y, de descripción, el aviso (disclaimer)", () => {
    expect(screen).toContain("const heroAts = done ? { percent: done.view.percent } : ats")
    expect(screen).toContain("<AtsHero ats={heroAts} description={done?.view.disclaimer} />")
    // y la generación verifica SOLA al terminar (ya no hace falta un botón «Verificar»)
    expect(hook).toContain("await verify(bundle, ctl)")
  })
  it("el asistente quita su cabecera y sus márgenes mientras está esa pantalla (y la recupera al salir)", () => {
    expect(profile).toContain("onBare?.(bare)")
    expect(profile).toContain("return () => onBare?.(false)")
    expect(profile).toMatch(/const bare = !!data && !home && view === "ats"/)
    expect(wizard).toContain("{!bare && <AppHeader")
    expect(wizard).toContain("onBare={setBare}")
    expect(wizard).toMatch(/bare \? "flex flex-1 flex-col"/)
  })
  it("el bloque de generar ya no trae su propio título «Versión ATS» ni su descripción, y el viejo `AtsVersion` desapareció", () => {
    expect(screen).not.toContain("Una copia de tu CV en un formato")
    expect(screen).not.toContain("<h3")
    expect(screen).toContain('aria-label="Versión ATS"')
    expect(() => read("components/jobs/ats-version.tsx")).toThrow()
  })
})
