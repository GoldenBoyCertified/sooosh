import { describe, expect, it } from "vitest"
import { fetchPortal, MAGNETO, PORTAL_MAX_FAILS } from "@/lib/sources/portals/portal"
import { fetchHimalayas, fetchRemotive, mapHimalayasJob, mapJobicyJob, mapRemotiveJob } from "@/lib/sources/adapters/remote"

/** Auditoría 1-ene-2027, I5 (un fallo en una página de portal) e I6 (fechas raras y fallos parciales en fuentes remotas). */

const sitemap = (n: number) => `<?xml version="1.0"?><urlset>${Array.from({ length: n }, (_, i) => `<url><loc>https://www.magneto365.com/co/empleos/desarrollador-backend-${i + 1}0000</loc><lastmod>2026-12-${String(10 + i).padStart(2, "0")}</lastmod></url>`).join("")}</urlset>`
const page = `<html><script type="application/ld+json">{"@type":"JobPosting","title":"Desarrollador Backend","description":"x","hiringOrganization":{"name":"A"},"jobLocation":{"address":{"addressCountry":"CO"}}}</script></html>`
const portalFetch = (n: number, fail: (call: number) => boolean) => {
  let call = 0
  return (async (u: string) => {
    const s = String(u)
    if (s.includes("robots")) return new Response("User-agent: *\nAllow: /", { status: 200 })
    if (s.includes("sitemap")) return new Response(sitemap(n), { status: 200 })
    call++
    if (fail(call)) throw new Error("The operation was aborted due to timeout")
    return new Response(page, { status: 200, headers: { "content-type": "text/html" } })
  }) as unknown as typeof fetch
}

describe("I5 · portal: una página que falla no pierde lo leído", () => {
  it("un timeout en la página 2 de 4: se conservan las otras 3", async () => {
    const r = await fetchPortal(MAGNETO, { fetchImpl: portalFetch(4, (c) => c === 2), pauseMs: 0, onlyTech: true })
    expect(r.jobs).toHaveLength(3)
    expect(r.notes?.join(" ")).toMatch(/1 páginas no se pudieron leer/)
  })
  it("fallos seguidos detienen la lectura y devuelven lo que ya se leyó", async () => {
    const r = await fetchPortal(MAGNETO, { fetchImpl: portalFetch(20, (c) => c > 2), pauseMs: 0, onlyTech: true })
    expect(r.jobs).toHaveLength(2)
    expect(r.notes?.join(" ")).toMatch(/se detuvo/)
    expect(r.complete).toBe(false)
  })
  it("un fallo suelto no corta la racha de las siguientes", async () => {
    const r = await fetchPortal(MAGNETO, { fetchImpl: portalFetch(12, (c) => c % 3 === 0), pauseMs: 0, onlyTech: true })
    expect(r.jobs.length).toBe(12 - 4)
    expect(PORTAL_MAX_FAILS).toBeGreaterThan(1)
  })
})

describe("I6 · fuentes remotas con fechas raras", () => {
  it.each(["", "basura", "2026-13-45"])("Remotive con publication_date %j no lanza", (d) => {
    expect(() => mapRemotiveJob({ id: 1, url: "https://r.com/1", title: "Dev", candidate_required_location: "Worldwide", publication_date: d, description: "x" })).not.toThrow()
  })
  it("Jobicy y Himalayas con fechas raras no lanzan y dejan la fecha vacía", () => {
    const j = mapJobicyJob({ id: 1, url: "https://j.com/1", jobTitle: "Dev", jobGeo: "Anywhere", pubDate: "ayer" })
    expect(j?.postedAt).toBeUndefined()
    const h = mapHimalayasJob({ title: "Dev", guid: "https://h.com/1", locationRestrictions: [], pubDate: "no", expiryDate: "tampoco" })
    expect(h?.postedAt).toBeUndefined()
    expect(h?.validThrough).toBeUndefined()
  })
  it("una fecha buena se conserva", () => {
    expect(mapJobicyJob({ id: 1, url: "https://j.com/1", jobTitle: "Dev", jobGeo: "Anywhere", pubDate: "2026-12-30T10:00:00Z" })?.postedAt).toBe("2026-12-30T10:00:00.000Z")
  })
})

describe("I6 · fallos parciales de fuentes remotas", () => {
  const job = { id: 7, url: "https://remotive.com/j/7", title: "Dev", company_name: "A", candidate_required_location: "Worldwide", publication_date: "2026-12-01T00:00:00", description: "<p>x</p>" }
  it("Remotive: una categoría caída no pierde las otras", async () => {
    let n = 0
    const f = (async () => (++n === 3 ? new Response("x", { status: 500 }) : Response.json({ jobs: [{ ...job, id: n }] }))) as unknown as typeof fetch
    const r = await fetchRemotive({ fetchImpl: f, pauseMs: 0 })
    expect(r.jobs.length).toBe(5)
    expect(r.notes?.length).toBe(1)
  })
  it("Remotive: si TODAS fallan, es un error de la fuente", async () => {
    const f = (async () => new Response("x", { status: 500 })) as unknown as typeof fetch
    await expect(fetchRemotive({ fetchImpl: f, pauseMs: 0 })).rejects.toThrow(/500/)
  })
  it("Himalayas: un país caído no pierde los otros; dos seguidos sin nada detienen", async () => {
    const f = (async (u: string) => (String(u).includes("country=CO") ? new Response("x", { status: 500 }) : Response.json({ jobs: [{ title: "Dev", guid: `https://h.com/${u}`, locationRestrictions: [] }] }))) as unknown as typeof fetch
    const ok = await fetchHimalayas({ fetchImpl: f, pauseMs: 0 })
    expect(ok.jobs.length).toBe(5)
    let calls = 0
    const down = (async () => (calls++, new Response("x", { status: 403 }))) as unknown as typeof fetch
    await expect(fetchHimalayas({ fetchImpl: down, pauseMs: 0 })).rejects.toThrow()
    expect(calls).toBe(2)
  })
})
