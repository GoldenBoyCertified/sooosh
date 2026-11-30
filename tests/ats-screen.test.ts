import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

describe("pantalla «Optimizar para ATS» (30-nov-2026, pedido de Juan)", () => {
  const profile = read("components/steps/step-profile.tsx")
  const wizard = read("components/wizard/wizard.tsx")
  const screen = read("components/ats/ats-screen.tsx")
  const hook = read("components/ats/use-ats-generation.ts")

  it("reutiliza el contenedor de las demás pantallas (PageShell): barra con «volver» y título, en el ancho «narrow», con el contenido anclado ARRIBA (no centrado en vertical)", () => {
    expect(profile).toContain("<AtsScreen")
    expect(screen).toContain('<PageShell width="narrow" title="Optimizar para ATS"')
    expect(screen).toContain('back={{ onClick: onBack, text: "Volver al inicio" }}') // el botón de arriba dice «Volver al inicio»
    expect(screen).not.toContain("justify-center") // centrado en vertical movía todo al cambiar la altura (pasos, resultados)
    expect(screen).not.toContain("<StickyHeader")
    expect(screen).not.toContain("max-w-4xl")
  })
  it("se ve la tarjeta del CV del inicio (la misma, sin la línea de afinidad)", () => {
    expect(screen).toMatch(/<CvFileCard file=\{\{ \.\.\.cvFile, ats: null \}\} onChange=\{onChangeFile\}/)
  })
  it("1 · «Lo que le falta a tu CV» desaparece al generar, hacia abajo y con desenfoque, y los demás bloques se deslizan a su sitio (FlowBlock)", () => {
    expect(screen).toContain('import { FlowBlock, FlowCollapse, FlowPresence } from "@/components/motion/flow-block"')
    expect(screen).toMatch(/\{\(phase\.k === "idle" \|\| phase\.k === "error"\) && \(\s*<FlowBlock presence key="falta">\s*<AtsContext/)
    const flow = read("components/motion/flow-block.tsx")
    expect(flow).toMatch(/exit: \{ \.\.\.hidden, transition: TRANSITION_OUT \}/) // sale desenfocado y hacia abajo (+y)
    expect(flow).toContain("y: MOTION.offset")
    expect(flow).toContain("filter: `blur(${MOTION.blur}px)`")
  })
  it("2 · los pasos del proceso aparecen DEBAJO de la tarjeta del CV (y arriba del botón), no arriba del título", () => {
    const card = screen.indexOf("<CvFileCard")
    const stages = screen.indexOf("<AtsStages")
    const hero = screen.indexOf("<AtsHero")
    const button = screen.indexOf('<section aria-label="Versión ATS"')
    expect(hero).toBeLessThan(card)
    expect(card).toBeLessThan(stages)
    expect(stages).toBeLessThan(button)
    expect(screen).toMatch(/\{busy && \(\s*<FlowBlock presence key="pasos">\s*<AtsStages/)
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
    // cancelar vuelve a lo que se veía antes (la versión guardada, si había) o al inicio
    expect(hook).toMatch(/cancel = useCallback\(\(\) => \{\s*abort\.current\?\.abort\(\)\s*setPhase\(previous\.current \?\? \{ k: "idle" \}\)/)
  })
  it("4 · al terminar: el mismo título con la afinidad NUEVA y, de descripción, el aviso (disclaimer)", () => {
    expect(screen).toContain("const heroAts = view ? { percent: view.percent } : ats")
    expect(screen).toContain("<AtsHero ats={heroAts} ready={!!view} description={view?.disclaimer} fromPercent={fromPercent} />") // «Tu versión ATS está lista» + el porcentaje nuevo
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

  it("durante el análisis se oculta el título con su descripción, colapsando su alto y con la duración más suave; vuelve al terminar o cancelar", () => {
    const screen = read("components/ats/ats-screen.tsx")
    expect(screen).toMatch(/<FlowCollapse show=\{!busy\}>\s*<AtsHero ats=\{heroAts\} ready=\{!!view\} description=\{view\?\.disclaimer\} fromPercent=\{fromPercent\} \/>\s*<\/FlowCollapse>/)
    const flow = read("components/motion/flow-block.tsx")
    const collapse = flow.slice(flow.indexOf("export function FlowCollapse"))
    expect(collapse).toContain("TRANSITION_SOFT") // 0,9 s: la más lenta de la app
    expect(collapse).toContain("height: 0")
    expect(collapse).toContain("marginBottom: -FLOW_GAP") // cede también el espacio entre bloques
    expect(collapse).toContain("filter: `blur(${MOTION.blur}px)`")
    expect(collapse).toMatch(/if \(reduce\) return show \? <div>\{children\}<\/div> : null/)
  })
})
