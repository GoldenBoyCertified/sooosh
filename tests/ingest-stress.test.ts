import { describe, expect, it } from "vitest"
import { externalToDraft } from "@/lib/sources/normalize"
import { classifyRole, FAMILIES } from "@/lib/jobs/classify"
import { jobFromPage, MAGNETO } from "@/lib/sources/portals/portal"
import type { ExternalJob } from "@/lib/sources/types"

/** Pruebas de fuerza de la ingesta (Juan, 30-dic-2026: «probar todo al máximo, hasta que se rompa»). Generador con semilla fija: si falla, se reproduce igual. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}
const pick = <T,>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length)]

const TITLES = ["", " ", "x", "Desarrollador/a Full Stack", "DISEÑADOR/A GRÁFICO/A", "Product Designer (UX/UI) — Remoto", "C++ Developer", "C# Developer", "Ingeniero de datos 🚀", "a".repeat(5000), "\u0000\u0001 control", "Analista; DROP TABLE jobs;--", "<script>alert(1)</script> Dev", "Senior   ".repeat(300), "((((((((((a|a)*)*)*)*)*)*)*", "ñandú ÁÉÍÓÚ ü", "Diseñador/a de modas", "QA Tester Jr 2-3 años", "Desarrollador con 99999 años de experiencia", "Arquitecto/a de soluciones", "UX Researcher (a)", "disenador a grafico a"]
const PLACES = [undefined, "", "Bogotá, Colombia", "Santiago, Chile", "Remote", "Madrid, España", "Austin, TX, US", "Ciudad de México", "???", "Guadalajara, ES", "x".repeat(3000), "Medellín, Antioquia, CO", "\u202eRTL"]
const COUNTRIES = [undefined, [], ["CO"], ["Chile"], ["Remote"], ["XX", "ZZ"], ["", " "], ["Colombia", "México", "Perú", "Chile", "Argentina", "Uruguay"]]
const LINES = ["• Experiencia de 3 años en React", "Requisitos:", "Responsabilidades", "- Liderar el equipo", "Salario: COP 8.000.000 a 12.000.000", "Más de 100 años de experiencia", "", "• ", "•", "   ", "Remoto desde cualquier lugar de Latinoamérica", "Tenés que vivir en Montevideo", "Usamos Python, SQL, AWS, Docker y Figma", "x".repeat(2000), "<b>html</b> &amp; &nbsp; &#x41;", "\t\t"]
const YEARS: (number | undefined)[] = [undefined, -1, 0, 3, 51, 1e9, NaN, 2.5]

function fakeJob(r: () => number, i: number): ExternalJob {
  const n = Math.floor(r() * 12)
  const desc = Array.from({ length: n }, () => pick(r, LINES)).join("\n")
  return {
    sourceKey: "portal:test",
    sourceName: "test",
    externalId: String(i),
    url: pick(r, ["https://example.com/job/1", "not a url", "", "https://example.com/" + "a".repeat(3000), "http://exámple.com/ñ?utm_source=x#frag"]),
    title: pick(r, TITLES),
    company: pick(r, [undefined, "", "Acme S.A.S.", "x".repeat(900)]),
    locationText: pick(r, PLACES),
    countries: pick(r, COUNTRIES) as string[] | undefined,
    remote: pick(r, [undefined, true, false]),
    postedAt: pick(r, [undefined, "2026-12-01", "ayer", "9999-99-99", ""]),
    validThrough: pick(r, [undefined, "2020-01-01", "nunca"]),
    salary: pick(r, [undefined, { min: 1, max: 2, currency: "COP", period: "month" }, { min: NaN, max: -5, currency: "???", period: "month" }]) as ExternalJob["salary"],
    description: desc,
    structured: pick(r, [undefined, { requirements: ["", "x".repeat(900)] }, { skills: ["React", "", "React"] }, { responsibilities: [] }]),
  }
}

describe("ingesta: pruebas de fuerza", () => {
  it("20.000 ofertas hostiles: nunca lanza y, si devuelve una tarjeta, es válida", () => {
    const r = rng(2026)
    let ok = 0, nulos = 0
    const errores = new Map<string, number>()
    for (let i = 0; i < 20_000; i++) {
      const j = fakeJob(r, i)
      try {
        const out = externalToDraft(j)
        if (!out) { nulos++; continue }
        ok++
        expect(out.draft.title.length).toBeGreaterThan(0)
        expect(out.draft.title.length).toBeLessThanOrEqual(200)
        expect(Array.isArray(out.draft.regions)).toBe(true)
        expect(Object.keys(FAMILIES)).toContain(out.draft.roleFamily)
        expect(typeof out.dedupe).toBe("string")
      } catch (e) {
        const k = (e as Error).message.replace(/\s+/g, " ").slice(0, 100)
        errores.set(k, (errores.get(k) ?? 0) + 1)
      }
    }
    // Lo que lance se cuenta como «inválida» en sync (no tira la lectura), pero debe ser rarísimo y conocido: se lista para poder corregirlo.
    console.log("válidas", ok, "descartadas", nulos, "errores", Object.fromEntries(errores))
    expect([...errores.values()].reduce((a, b) => a + b, 0)).toBe(0)
  }, 300_000)

  it("el clasificador no se cuelga con textos adversarios (sin explosión de expresiones regulares)", () => {
    const adversarios = ["a".repeat(50_000), ("diseñador ".repeat(5_000)), "(".repeat(20_000), "ux ".repeat(20_000) + "!", "\u0000".repeat(10_000), "disenador a ".repeat(4_000), ("analista de ".repeat(3_000)) + "x"]
    for (const t of adversarios) {
      const t0 = performance.now()
      classifyRole({ title: t })
      expect(performance.now() - t0, `tardó demasiado con «${t.slice(0, 20)}…»`).toBeLessThan(1500)
    }
  })

  it("el clasificador siempre devuelve una familia conocida, sea cual sea la entrada", () => {
    const r = rng(7)
    for (let i = 0; i < 5_000; i++) {
      const t = Array.from({ length: Math.floor(r() * 8) }, () => pick(r, [...TITLES, "de", "a", "/a", "(a)", "ux", "ingeniero", "diseñador", "grafico", "qa", "lider", "2", "-", ".", "ñ"])).join(" ")
      const c = classifyRole({ title: t, department: pick(r, [null, undefined, "", "Engineering", "Design", "ñ"]), skills: pick(r, [undefined, [], ["react"], Array(30).fill("sql")]) })
      expect(Object.keys(FAMILIES)).toContain(c.family)
    }
  })

  it("páginas de oferta rotas o hostiles: devuelve null o una oferta, nunca lanza", () => {
    const paginas = [
      "", "<html></html>", "<script type=application/ld+json>{</script>", "<script type=application/ld+json>null</script>",
      "<script type=application/ld+json>[]</script>", "<script type=application/ld+json>{\"@type\":\"JobPosting\"}</script>",
      "<script type=application/ld+json>{\"@type\":\"JobPosting\",\"title\":\"Dev\",\"description\":null}</script>",
      "<script type=application/ld+json>{\"@graph\":[{\"@type\":\"JobPosting\",\"title\":123,\"description\":{}}]}</script>",
      "<script type=application/ld+json>{\"@type\":[\"JobPosting\"],\"title\":\"Dev\",\"description\":\"<p>x</p>\",\"jobLocation\":[{\"address\":null}],\"baseSalary\":{\"value\":{\"minValue\":\"abc\"}}}</script>",
      "<script type=application/ld+json>" + "{\"a\":".repeat(2000) + "1" + "}".repeat(2000) + "</script>",
      "<script type=application/ld+json>{\"@type\":\"JobPosting\",\"title\":\"" + "x".repeat(2_000_000) + "\"}</script>",
      "\u0000\u0001<<<>>>&&&;;;",
    ]
    for (const p of paginas) {
      expect(() => jobFromPage(MAGNETO, "https://www.magneto365.com/co/empleos/dev-1", p)).not.toThrow()
    }
  })

  it("Magneto: lee todos los países, saca el país de la ruta y reconoce diseñadores con la «a» suelta", () => {
    expect(MAGNETO.jobUrl.test("https://www.magneto365.com/hn/empleos/oficial-de-gestion-telefonica-cobros-6507-49883-1204756")).toBe(true)
    expect(MAGNETO.jobUrl.test("https://www.magneto365.com/co/empleos/disenador-a-grafico-a-1234567")).toBe(true)
    expect(MAGNETO.jobUrl.test("https://www.magneto365.com/co/empleos")).toBe(false)
    expect(MAGNETO.countryFromUrl?.("https://www.magneto365.com/mx/empleos/dev-1")).toBe("MX")
    expect(MAGNETO.titleFromUrl("https://www.magneto365.com/co/empleos/disenador-a-grafico-a-1234567")).toBe("disenador a grafico a")
    for (const t of ["disenador a grafico a", "disenador", "director creativo", "arquitecto bim", "ilustrador", "animador 3d", "practicante de diseno"]) expect(classifyRole({ title: t }).tech, t).toBe(true)
    for (const t of ["disenador de modas", "disenador de energia fotovoltaica", "disenador mecanico", "auxiliar de cocina", "auxiliar de ruta bodega", "analista de nomina"]) expect(classifyRole({ title: t }).tech, t).toBe(false)
  })
})

describe("cargos de producto y datos (Wompi, 30-dic-2026)", () => {
  it("«Analista de Producto», «Líder de Producto» e «Ingeniería de datos» son del sector; el producto de almacén no", () => {
    for (const t of ["Analista de Producto", "Líder de Producto", "Gerente de Producto Senior", "Ingenieria de datos", "Ingeniería de Datos"]) expect(classifyRole({ title: t }).tech, t).toBe(true)
    for (const t of ["analista de producto terminado", "especialista de producto sector oftalmologico", "ingenieria civil"]) expect(classifyRole({ title: t }).tech, t).toBe(false)
  })
})
