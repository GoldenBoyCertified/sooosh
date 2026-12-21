import { describe, expect, it } from "vitest"
import { mapGemJob } from "@/lib/sources/adapters/gem"
import { parseAtsUrl } from "@/lib/sources/companies"
import { detectBoard } from "@/lib/sources/detect"
import { platformMessage, platformOf } from "@/lib/sources/platforms"

const lookup = async () => ["93.184.216.34"]

describe("catálogo de plataformas", () => {
  it("reconoce el sistema por la dirección y dice si se puede leer", () => {
    expect(platformOf("https://porch.wd1.myworkdayjobs.com/careers")?.id).toBe("workday")
    expect(platformOf("https://careers-acme.icims.com/jobs")).toMatchObject({ id: "icims", status: "closed" })
    expect(platformOf("ats.rippling.com/acme/jobs")).toMatchObject({ id: "rippling", status: "blocked" })
    expect(platformOf("https://acme.com/empleo")).toBeNull()
  })
  it("el mensaje explica qué sistema es y qué hacer", () => {
    expect(platformMessage(platformOf("https://acme.icims.com/jobs")!)).toMatch(/iCIMS.*API pública.*enlace de cada oferta/)
    expect(platformMessage(platformOf("https://ats.rippling.com/acme/jobs")!)).toMatch(/Rippling.*protege/)
  })
  it("agregar un sistema que no sabemos leer falla con ese mensaje, sin abrir la página", async () => {
    const never = (async () => { throw new Error("no debe abrir nada") }) as unknown as typeof fetch
    await expect(detectBoard("https://careers-acme.icims.com/jobs", { fetchImpl: never, lookup })).rejects.toThrow(/iCIMS/)
  })
})

describe("Gem", () => {
  it("reconoce el tablero en el enlace público y en la API", () => {
    expect(parseAtsUrl("https://jobs.gem.com/gem/am9icG9zdDox")).toEqual({ ats: "gem", token: "gem" })
    expect(parseAtsUrl("https://api.gem.com/job_board/v0/acme/job_posts/")).toEqual({ ats: "gem", token: "acme" })
  })
  it("convierte una vacante", () => {
    const j = mapGemJob({ id: "x1", title: " Product Designer ", absolute_url: "https://jobs.gem.com/acme/x1", content_plain: "Texto\n• SQL", first_published_at: "2026-03-05T00:36:12.573Z", employment_type: "full_time", location_type: "remote", location: { name: "Bogotá, Colombia" }, departments: [{ name: "Design" }] }, "acme", "Acme")
    expect(j).toMatchObject({ sourceKey: "gem:acme", title: "Product Designer", company: "Acme", workMode: "remoto", remote: true, employmentType: "Tiempo completo", department: "Design", locationText: "Bogotá, Colombia" })
    expect(mapGemJob({ id: "x", title: "Sin enlace" }, "acme")).toBeNull()
  })
  it("detecta el tablero y cuenta las vacantes", async () => {
    const f = (async (u: string | URL) => {
      const url = String(u)
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /")
      if (url.includes("api.gem.com/job_board/v0/acme/job_posts")) return Response.json([{ id: "1", title: "Product Designer", absolute_url: "https://jobs.gem.com/acme/1", location: { name: "Bogotá, Colombia" } }, { id: "2", title: "Vendedor", absolute_url: "https://jobs.gem.com/acme/2" }])
      return new Response("", { status: 404 })
    }) as typeof fetch
    expect(await detectBoard("https://jobs.gem.com/acme", { fetchImpl: f, lookup })).toMatchObject({ ats: "gem", token: "acme", total: 2 })
  })
})
