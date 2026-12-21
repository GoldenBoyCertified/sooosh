import { describe, expect, it } from "vitest"
import { externalTarget, postItems } from "@/lib/offer/post"

const POST = `💣 3 BÚSQUEDAS ACTIVAS EN DISEÑO
.
Reuní vacantes abiertas hoy.
.
1. Líder Diseño UX/UI, Acme S.A.
Las Condes, presencial
https://lnkd.in/aaa-1

2. Product Designer (4+ años), vía Ejemplo
https://lnkd.in/bbb2

3. Ejecutivo de ventas, Otra
https://www.linkedin.com/jobs/view/123/
.
Nota: comparto como aporte.`

describe("publicación con varias ofertas", () => {
  it("separa cada oferta con su enlace y marca las del sector", () => {
    const items = postItems(POST)
    expect(items.map((i) => [i.url, i.title, i.tech])).toEqual([
      ["https://lnkd.in/aaa-1", "Líder Diseño UX/UI, Acme S.A", true],
      ["https://lnkd.in/bbb2", "Product Designer (4+ años), vía Ejemplo", true],
      ["https://www.linkedin.com/jobs/view/123/", "Ejecutivo de ventas, Otra", false],
    ])
    expect(items[0].text).toContain("Las Condes")
  })
  it("con un solo enlace no es una lista", () => {
    expect(postItems("Buscamos diseñador\nhttps://lnkd.in/abc")).toEqual([])
  })
  it("saca el destino del aviso de enlace externo", () => {
    const text = "This link will take you to a page that’s not on LinkedIn https://jobs.example.com/oferta/1"
    expect(externalTarget({ finalUrl: "https://lnkd.in/x", text })).toBe("https://jobs.example.com/oferta/1")
    expect(externalTarget({ finalUrl: "https://example.com", text })).toBeNull()
  })
})
