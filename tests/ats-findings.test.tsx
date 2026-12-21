import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { ATS_EXPLAINER, AtsContext, AtsHero } from "@/components/ats/ats-context"
import { atsHeroTitle } from "@/lib/ats/hero"
import { ORIGINAL_STAGES } from "@/lib/ats/client"
import { ATS_RULES } from "@/lib/ats/rules"
import { LEVEL_LABEL, summarizeFindings } from "@/lib/ats/findings"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
const text = (html: string) => html.replace(/<[^>]+>/g, "")
const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

const rule = (id: string, status: "pass" | "fail" | "na") => ({ ...ATS_RULES.find((r) => r.id === id)!, status })

describe("lo que le falta al CV: sale del verificador, sin IA", () => {
  it("lista solo reglas de formato que fallan, de más a menos importantes, con su arreglo", () => {
    const r = summarizeFindings([rule("ATS-F7", "fail"), rule("ATS-F3", "fail"), rule("ATS-T1", "fail"), rule("ATS-F1", "pass"), rule("ATS-K2", "na"), rule("ATS-F6", "fail") /* consejo de contenido */])
    expect(r.fail.map((f) => f.id)).toEqual(["ATS-F3", "ATS-T1", "ATS-F7"]) // C, A, B
    expect(r.fail.map((f) => f.level)).toEqual([LEVEL_LABEL.C, LEVEL_LABEL.A, LEVEL_LABEL.B])
    expect(r.fail[0].fix).toBe(ATS_RULES.find((x) => x.id === "ATS-F3")!.fix)
    expect(r.fail[0].groupLabel.length).toBeGreaterThan(0)
    // aplicables: sin los «na» ni los consejos; cumplen = aplicables − fallos
    expect(r.total).toBe(4)
    expect(r.ok).toBe(1)
  })
  it("sin ningún fallo, todo cumple", () => {
    const r = summarizeFindings([rule("ATS-F1", "pass"), rule("ATS-F2", "pass")])
    expect(r).toEqual({ fail: [], ok: 2, total: 2 })
  })
  it("la API de la afinidad del original devuelve los puntos, y el perfil guardado NO los almacena", () => {
    const api = read("app/api/ats/route.ts")
    expect(api).toContain("findings: summarizeFindings(report.rules)")
    const profile = read("components/steps/step-profile.tsx")
    expect(profile).toContain("const summary = v && { percent: v.percent, label: v.label, labelText: v.labelText }")
    expect(profile).toContain("setOriginalAts(summary, atsKey)")
  })
})

describe("pantalla «Optimizar para ATS»: contexto", () => {
    it("el título grande es corto y lleva la afinidad ATS (o dice que se está midiendo, o no promete nada si no se pudo medir)", () => {
    expect(atsHeroTitle({ percent: 69 })).toBe("Afinidad ATS: 69 %")
    expect(atsHeroTitle(undefined)).toBe("Midiendo afinidad ATS")
    expect(atsHeroTitle(null)).toBe("Tu CV y los ATS")
    const html = renderToStaticMarkup(<AtsHero ats={{ percent: 69 }} />)
    expect(text(html)).toContain("Afinidad ATS: 69 %") // el número es un `PopNumber`: su texto se parte en dígitos, se compara sin las etiquetas
    expect(html).toMatch(/<h2 class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl"/) // `display-title`: la prueba de título más grande y grueso
  })
  it("debajo del título, la descripción es qué es un ATS: sin cifras inventadas y diciendo que no hay norma oficial", () => {
    const html = renderToStaticMarkup(<AtsHero ats={{ percent: 69 }} />)
    expect(html).toContain("Un ATS es el programa con el que muchas empresas")
    expect(html.replace(/<[^>]+>/g, "").length).toBeLessThan(260) // título y descripción cortos
    expect(html).toContain("No hay una norma oficial")
    expect(`${ATS_EXPLAINER.body} ${ATS_EXPLAINER.note}`).not.toMatch(/\d+\s?%/) // ninguna estadística
  })
  it("sin archivo que revisar (CV reabierto) o con un formato no revisable, lo dice y no promete un análisis", () => {
    const html = renderToStaticMarkup(<AtsContext state={{ k: "none" }} />)
    expect(html).toContain("Lo que le falta a tu CV")
    expect(html).toContain("No pudimos revisar tu archivo")
    expect(html).toContain("solo leemos PDF y Word con texto")
  })
  it("mientras se revisa el archivo: los MISMOS pasos con porcentaje que al generar, con el paso real que informa el servidor", () => {
    const html = renderToStaticMarkup(<AtsContext state={{ k: "loading", stage: 1 }} />)
    expect(html).toContain('role="status"')
    for (const label of ORIGINAL_STAGES) expect(html).toContain(label)
    expect(html.match(/role="progressbar"/g)).toHaveLength(ORIGINAL_STAGES.length) // un porcentaje por paso
    expect(html.match(/aria-valuenow="100"/g)).toHaveLength(1) // «Leyendo tu archivo» ya está hecho
    expect(html).toContain('aria-current="step"') // y el actual es «Comprobando las reglas»
    expect(html).not.toContain("Revisando tu archivo…")
  })
  it("el orden de la pantalla: título + descripción, tarjeta del CV, pasos (solo al generar), botón de generar y, debajo, lo que le falta; la lista no usa IA", () => {
    const screen = read("components/ats/ats-screen.tsx")
    const order = ["<AtsHero", "<CvFileCard file={{ ...cvFile, ats: null }}", "<AtsStages", '<section aria-label="Versión ATS"', "<AtsContext"].map((t) => screen.indexOf(t))
    expect(order.every((n) => n >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    const ctx = read("components/ats/ats-context.tsx")
    expect(ctx).not.toMatch(/ollama|generateText|\/api\/ai/i)
  })

  it("«Lo que le falta a tu CV» va en una cápsula: fondo gris sólido, sin borde y esquinas redondeadas", () => {
    const html = renderToStaticMarkup(<AtsContext state={{ k: "none" }} />)
    expect(html).toMatch(/<section aria-labelledby="ats-missing"[^>]*class="[^"]*rounded-2xl bg-muted p-4/)
    expect(read("components/steps/step-profile.tsx")).not.toContain("<Separator") // la cápsula ya separa
  })

  it("los pasos son REALES: el servidor informa la etapa (NDJSON) y la verificación avisa cada fase en orden", () => {
    const route = read("app/api/ats/route.ts")
    expect(route).toContain("(body as { stream?: unknown }).stream === true")
    expect(route).toContain('verifyAtsFile({ file, fileName: name, cv: cv.data, source }, (i) => send({ t: "stage", i }))')
    const verify = read("lib/ats/verify.ts")
    expect(verify).toMatch(/onStage\?\.\(0\)\s*const ex = await extractFile\(input\.file\)\s*onStage\?\.\(1\)\s*return verifyExtraction/)
    expect(read("components/ats/use-original-findings.ts")).toContain('setState({ k: "loading", stage: i })')
    expect(ORIGINAL_STAGES).toEqual(["Leyendo tu archivo", "Comprobando las reglas ATS"])
  })
})
