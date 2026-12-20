import { describe, expect, it } from "vitest"
import { boardsInHtml, detectBoard } from "@/lib/sources/detect"

const lookup = async () => ["93.184.216.34"]
const page = `<meta property="og:site_name" content="Acme"><script>window.whr_embed(237337, {})</script>`
const fakeFetch = (async (u: string | URL) => {
  const url = String(u)
  if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nDisallow: /privado")
  if (url.includes("apply.workable.com/api/v1/widget/accounts/237337"))
    return Response.json({ name: "Acme", jobs: [{ title: "Product Designer", url: "https://apply.workable.com/j/1", country: "Colombia" }, { title: "Vendedor de tienda", url: "https://apply.workable.com/j/2", country: "Colombia" }] })
  return new Response(page, { headers: { "content-type": "text/html" } })
}) as typeof fetch

describe("detector de plataforma de empleo", () => {
  it("reconoce tableros enlazados e incrustados", () => {
    const html = `<a href="https://jobs.lever.co/acme/1">x</a><script src="https://boards.greenhouse.io/embed/job_board/js?for=otra"></script>${page}<script src="https://www.workable.com/assets/embed.js"></script>`
    expect(boardsInHtml(html).map((b) => `${b.ats}:${b.token}`).sort()).toEqual(["greenhouse:otra", "lever:acme", "workable:237337"])
  })
  it("cuenta solo las vacantes del sector", async () => {
    expect(await detectBoard("acme.com/empleo", { fetchImpl: fakeFetch, lookup })).toMatchObject({ ats: "workable", token: "237337", name: "Acme", total: 2, sector: 1, samples: ["Product Designer"] })
  })
  it("no lee direcciones de la red local ni lo que el sitio prohíbe", async () => {
    await expect(detectBoard("acme.com", { fetchImpl: fakeFetch, lookup: async () => ["127.0.0.1"] })).rejects.toThrow(/seguridad/)
    await expect(detectBoard("acme.com/privado", { fetchImpl: fakeFetch, lookup })).rejects.toThrow(/no permite/)
  })
})
