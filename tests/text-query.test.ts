import { describe, expect, it } from "vitest"
import { buildTextQuery } from "@/lib/jobs/text-query"

describe("consulta de texto de la búsqueda", () => {
  it("amplía con equivalentes en español e inglés y pide todas las palabras", () => {
    const q = buildTextQuery("diseñador ux")
    expect(q.strict).toContain("'designer'")
    expect(q.strict).toContain("'disenador':*")
    expect(q.strict).toContain(" & ")
    expect(q.relaxed).toContain(" | ")
  })
  it("«remoto» es modalidad, no texto", () => {
    const q = buildTextQuery("remoto diseñador")
    expect(q.mode).toBe("remoto")
    expect(q.tokens).toEqual(["disenador"])
    expect(q.relaxed).toBeNull()
  })
  it("ui/ux y ux/ui son un solo grupo", () => {
    expect(buildTextQuery("ui/ux").strict).toBe("('ux' | 'ui')")
  })
  it("«user experience» y «experiencia de usuario» son UX; «user interface» es UI (Juan, product designer)", () => {
    expect(buildTextQuery("experiencia de usuario").strict).toContain("'user' <-> 'experience'")
    expect(buildTextQuery("user experience designer").strict).toContain("'experiencia' <-> 'de' <-> 'usuario'")
    expect(buildTextQuery("user interface").strict).toContain("'user' <-> 'interface'")
    expect(buildTextQuery("ux designer").strict).toContain("'user' <-> 'experience'")
    expect(buildTextQuery("user experience user interface").strict).toBe("('ux' | 'ui')")
  })
  it("front end = frontend = front-end", () => {
    expect(buildTextQuery("front end").strict).toContain("('front' <-> 'end')")
  })
  it("palabras vacías y consulta vacía", () => {
    expect(buildTextQuery("empleo de analista").tokens).toEqual(["analista"])
    expect(buildTextQuery("de la").strict).toBeNull()
  })
  it("nunca deja pasar caracteres que rompan la consulta", () => {
    const q = buildTextQuery("a' | b & (c) :* <->")
    expect(q.strict ?? "").not.toMatch(/[^a-z0-9+#.'\s()|&<>:*-]/)
  })
})
