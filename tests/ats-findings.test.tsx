import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { ATS_EXPLAINER, AtsContext, AtsHero } from "@/components/ats/ats-context"
import { atsHeroTitle } from "@/lib/ats/hero"
import { ATS_RULES } from "@/lib/ats/rules"
import { LEVEL_LABEL, summarizeFindings } from "@/lib/ats/findings"
import { cvSchema } from "@/lib/schemas/cv"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))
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
  const cv = cvSchema.parse({ header: { fullName: "Ana Pérez" } })
  it("el título grande es corto y lleva la afinidad ATS (o dice que se está midiendo, o no promete nada si no se pudo medir)", () => {
    expect(atsHeroTitle({ percent: 69 })).toBe("Afinidad ATS: 69 %")
    expect(atsHeroTitle(undefined)).toBe("Midiendo afinidad ATS")
    expect(atsHeroTitle(null)).toBe("Tu CV y los ATS")
    const html = renderToStaticMarkup(<AtsHero ats={{ percent: 69 }} />)
    expect(html).toContain("Afinidad ATS: 69 %")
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
    const html = renderToStaticMarkup(<AtsContext cv={cv} file={{ id: "x.pdf", name: "x.pdf", size: 0 }} />)
    expect(html).toContain("Lo que le falta a tu CV")
    expect(html).toContain("No pudimos revisar tu archivo")
    expect(html).toContain("solo leemos PDF y Word con texto")
  })
  it("con archivo, muestra «Revisando tu archivo…» mientras llega el análisis", () => {
    const html = renderToStaticMarkup(<AtsContext cv={cv} file={{ id: "x.pdf", name: "x.pdf", size: 1000 }} />)
    expect(html).toContain("Revisando tu archivo…")
  })
  it("el orden de la pantalla: título + descripción, tarjeta del CV, botón de generar y, debajo, lo que le falta; la lista no usa IA", () => {
    const profile = read("components/steps/step-profile.tsx")
    const i = profile.indexOf("<AtsHero")
    expect(i).toBeGreaterThan(0)
    const order = ["<AtsHero", "<CvFileCard file={{ ...fileFacts, ats: null }}", "<AtsVersion", "<AtsContext"].map((t) => profile.indexOf(t, i - 5))
    expect(order.every((n) => n >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    const ctx = read("components/ats/ats-context.tsx")
    expect(ctx).not.toMatch(/ollama|generateText|\/api\/ai/i)
  })

  it("«Lo que le falta a tu CV» va en una cápsula: borde gris suave y esquinas redondeadas", () => {
    const html = renderToStaticMarkup(<AtsContext cv={cvSchema.parse({ header: { fullName: "Ana Pérez" } })} file={{ id: "x.pdf", name: "x.pdf", size: 0 }} />)
    expect(html).toMatch(/<section aria-labelledby="ats-missing"[^>]*class="[^"]*rounded-2xl border p-4/)
    expect(read("components/steps/step-profile.tsx")).not.toContain("<Separator") // la cápsula ya separa
  })
})
