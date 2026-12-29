import { describe, expect, it } from "vitest"
import { readPostFields } from "@/lib/offer/post-fields"
import { POSTS } from "./fixtures/linkedin-posts"

/** Banco de lectura de publicaciones: cada campo se mide por separado y la prueba falla si la exactitud baja del umbral. */
const fields = POSTS.map((g) => ({ g, f: readPostFields(g.text) }))
const hiring = fields.filter(({ g }) => g.title && g.title !== "Vacante de LinkedIn")
const acc = (xs: boolean[]) => (xs.length ? xs.filter(Boolean).length / xs.length : 1)

describe("lectura de publicaciones de LinkedIn (banco con respuesta conocida)", () => {
  it("las que no son vacante no se leen; sin cargo claro el título es neutro, nunca una oración ni un saludo", () => {
    expect(readPostFields(POSTS.find((g) => g.name.startsWith("no es una vacante"))!.text)).toBeNull()
    expect(readPostFields(POSTS.find((g) => g.name.startsWith("sin cargo claro"))!.text)?.title).toBe("Vacante de LinkedIn")
  })
  it("título exacto en todas", () => {
    for (const { g, f } of hiring) expect({ n: g.name, t: f?.title }).toEqual({ n: g.name, t: g.title })
  })
  it("empresa, país, modalidad, sueldo, años y contacto", () => {
    const check = (pick: (g: (typeof POSTS)[number]) => unknown, got: (f: NonNullable<ReturnType<typeof readPostFields>>) => unknown, min: number, label: string) => {
      const rows = hiring.filter(({ g }) => pick(g) !== undefined)
      const a = acc(rows.map(({ g, f }) => !!f && got(f) === pick(g)))
      expect({ label, a: a >= min }).toEqual({ label, a: true })
    }
    check((g) => g.company, (f) => f.company, 1, "empresa")
    check((g) => g.country, (f) => f.countries[0], 0.85, "país")
    check((g) => g.workMode, (f) => f.workMode, 0.85, "modalidad")
    check((g) => g.salaryMin, (f) => f.salary?.min, 1, "sueldo")
    check((g) => g.yearsMin, (f) => f.years?.min, 0.85, "años")
    check((g) => g.contact, (f) => f.contact, 1, "contacto")
  })
  it("requisitos: al menos los esperados", () => {
    const a = acc(hiring.map(({ g, f }) => (f?.requirements.length ?? 0) >= g.requirements))
    expect(a).toBeGreaterThanOrEqual(0.85)
  })
  it("los deseables «(plus)» no se cuentan como requisitos", () => {
    const f = readPostFields(POSTS.find((g) => g.name.startsWith("viñetas con guion"))!.text)!
    expect(f.niceToHave.length).toBe(2)
    expect(f.requirements.join(" ")).not.toMatch(/psicolog|motion/i)
  })
})
