import { describe, expect, it } from "vitest"
import { boardsInHtml, detectBoard, workdayBoard } from "@/lib/sources/detect"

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

describe("Workday (myworkdayjobs.com)", () => {
  it("reconoce el tablero desde el enlace, con o sin idioma y con su API", () => {
    const want = { ats: "workday", token: "porch.wd1.careers" }
    expect(workdayBoard("https://porch.wd1.myworkdayjobs.com/careers?locationCountry=e8106cd6a3534f2dba6fdee2d41db89d")).toEqual(want)
    expect(workdayBoard("https://porch.wd1.myworkdayjobs.com/en-US/careers/job/Remote/Designer_R1")).toEqual(want)
    expect(workdayBoard("https://porch.wd1.myworkdayjobs.com/wday/cxs/porch/careers/jobs")).toEqual(want)
    expect(workdayBoard("https://wd1.myworkdayjobs.com/careers")).toBeNull()
    expect(workdayBoard("https://acme.com/careers")).toBeNull()
  })
  it("si el tablero bloquea la lectura automática, lo dice en vez de «no se reconoce»", async () => {
    const blocked = (async () => new Response("challenge", { status: 429 })) as unknown as typeof fetch
    await expect(detectBoard("https://porch.wd1.myworkdayjobs.com/careers", { fetchImpl: blocked, lookup })).rejects.toThrow(/Workday.*protección/)
  })
})
