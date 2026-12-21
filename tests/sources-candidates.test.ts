import { describe, expect, it } from "vitest"
import { careerUrls, domainGuesses, probeDomain, resolveDomain, slugOf } from "@/lib/sources/candidates"

const lookup = async () => ["93.184.216.34"]
const page = (body: string) => new Response(body, { headers: { "content-type": "text/html" } })

describe("candidatas: dominios y páginas de empleo", () => {
  it("saca el nombre y los dominios posibles", () => {
    expect(slugOf("Mercado Libre S.A.")).toBe("mercadolibresa")
    expect(domainGuesses("Treinta")).toContain("treinta.co")
    expect(domainGuesses("Ab")).toEqual([])
  })
  it("las páginas de empleo van de la más probable a la portada", () => {
    const u = careerUrls("acme.co")
    expect(u[0]).toBe("https://acme.co/careers")
    expect(u).toContain("https://careers.acme.co")
    expect(u.at(-1)).toBe("https://acme.co")
  })
  it("resuelve el dominio solo si la página menciona a la empresa", async () => {
    const f = (async (u: string | URL) => {
      const url = String(u)
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /")
      if (url === "https://acme.com/") return page("<title>Otra cosa distinta</title>")
      if (url === "https://acme.co/") return page("<title>Acme · pagos</title>")
      return new Response("", { status: 404 })
    }) as typeof fetch
    expect(await resolveDomain("Acme", { fetchImpl: f, lookup })).toBe("acme.co")
  })
  it("halla el tablero a partir de la página de empleo del dominio", async () => {
    const f = (async (u: string | URL) => {
      const url = String(u)
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /")
      if (url === "https://acme.co/careers") return page('<a href="https://boards.greenhouse.io/acme">Vacantes</a>')
      if (url.includes("boards-api.greenhouse.io/v1/boards/acme/jobs")) return Response.json({ jobs: [{ id: 1, title: "Product Designer", absolute_url: "https://boards.greenhouse.io/acme/jobs/1", location: { name: "Bogotá, Colombia" }, updated_at: "2026-12-01T00:00:00Z", content: "" }] })
      return new Response("", { status: 404 })
    }) as typeof fetch
    const p = await probeDomain("acme.co", "Acme", { fetchImpl: f, lookup })
    expect(p.board).toMatchObject({ ats: "greenhouse", token: "acme" })
    expect(p.careersUrl).toBe("https://acme.co/careers")
  })
  it("sin página de empleo ni sistema conocido queda como sin tablero", async () => {
    const f = (async (u: string | URL) => (String(u).endsWith("/robots.txt") ? new Response("User-agent: *\nAllow: /") : new Response("", { status: 404 }))) as typeof fetch
    expect(await probeDomain("vacia.co", "Vacía", { fetchImpl: f, lookup })).toMatchObject({ status: "sin_tablero" })
  })
})
