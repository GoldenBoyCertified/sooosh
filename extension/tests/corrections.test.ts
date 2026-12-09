import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { applyCorrections, correctionKey, labelKey, MAX_CORRECTIONS, rememberCorrection, sanitizeCorrections } from "../core/corrections"
import { collectFields } from "../core/fields"
import { planFill } from "../core/plan"
import { buildValues } from "../core/profile"
import type { CV } from "../../lib/schemas/cv"

const cv = { header: { fullName: "Ana Cruz", email: "ana@example.com", phone: "+573001234567", location: "Bogotá, Colombia", taglines: [], links: [{ label: "L", url: "https://linkedin.com/in/ana" }] }, experience: [], education: [], skills: [] } as unknown as CV
const fieldsOf = (html: string) => collectFields(parseHTML(`<!doctype html><html><body>${html}</body></html>`).document)
const FORM = `<label for="e">Email</label><input id="e" type="email" name="email" autocomplete="email"><label for="l">LinkedIn Profile</label><input id="l" name="linkedin">`

describe("claves", () => {
  test("por sitio y por etiqueta normalizada (sin tildes, mayúsculas ni signos)", () => {
    expect(correctionKey("Jobs.Bold.co", "Teléfono *")).toBe("jobs.bold.co|telefono")
    expect(labelKey("LinkedIn Profile")).toBe("linkedin profile")
  })
})

describe("recordar", () => {
  test("vaciar anula un valor anterior y un valor anula un vaciar", () => {
    let c = rememberCorrection({}, "k", { value: "x" }, 1)
    expect(c.k).toEqual({ value: "x", at: 1 })
    c = rememberCorrection(c, "k", { skip: true }, 2)
    expect(c.k).toEqual({ skip: true, at: 2 })
    c = rememberCorrection(c, "k", { value: "y" }, 3)
    expect(c.k).toEqual({ value: "y", at: 3 })
  })
  test("un valor vacío o larguísimo no se recuerda", () => {
    expect(rememberCorrection({}, "k", { value: "" })).toEqual({})
    expect(rememberCorrection({}, "k", { value: "x".repeat(301) })).toEqual({})
  })
  test(`con más de ${MAX_CORRECTIONS} entradas caen las más viejas`, () => {
    let c = {}
    for (let i = 0; i < MAX_CORRECTIONS + 5; i++) c = rememberCorrection(c, `k${i}`, { skip: true }, i)
    expect(Object.keys(c)).toHaveLength(MAX_CORRECTIONS)
    expect(c).not.toHaveProperty("k0")
    expect(c).toHaveProperty(`k${MAX_CORRECTIONS + 4}`)
  })
})

describe("sanitizeCorrections", () => {
  test("descarta lo que no es una corrección válida", () => {
    const c = sanitizeCorrections({ a: { skip: true, at: 5 }, b: { value: "x", at: 6 }, c: { value: "" }, d: "texto", e: { skip: false }, ["x".repeat(300)]: { skip: true } })
    expect(Object.keys(c).sort()).toEqual(["a", "b"])
    expect(sanitizeCorrections(null)).toEqual({})
  })
})

describe("aplicar al plan", () => {
  const f = fieldsOf(FORM)
  const base = planFill(f, buildValues(cv))
  const host = "jobs.example.com"

  test("lo que la persona vació antes ya no se llena aquí", () => {
    const plan = applyCorrections(base, f, { [correctionKey(host, "LinkedIn Profile")]: { skip: true, at: 1 } }, host)
    expect(plan[1]).toMatchObject({ state: "otro" })
    expect(plan[1].value).toBeUndefined()
    expect(plan[0].state).toBe("seguro")
  })
  test("lo que la persona corrigió antes se usa y sale confirmado", () => {
    const plan = applyCorrections(base, f, { [correctionKey(host, "Email")]: { value: "otro@correo.com", at: 1 } }, host)
    expect(plan[0]).toMatchObject({ state: "seguro", value: "otro@correo.com", confirmed: true })
    expect(plan[0].reason).toMatch(/corregiste/)
  })
  test("es por sitio: en otro sitio no aplica", () => {
    const plan = applyCorrections(base, f, { [correctionKey(host, "Email")]: { skip: true, at: 1 } }, "otro.example.com")
    expect(plan[0].state).toBe("seguro")
  })
  test("no toca lo sensible, lo bloqueado ni lo que la página ya traía", () => {
    const g = fieldsOf(`<label for="g">Gender</label><input id="g" name="g"><label for="e">Email</label><input id="e" type="email" name="email" value="ya@estaba.co">`)
    const plan = planFill(g, buildValues(cv))
    const out = applyCorrections(plan, g, { [correctionKey(host, "Gender")]: { value: "x", at: 1 }, [correctionKey(host, "Email")]: { skip: true, at: 1 } }, host)
    expect(out[0].state).toBe("sensible")
    expect(out[1].state).toBe("ya_tenia_valor")
  })
})
