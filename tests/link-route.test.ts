import { beforeEach, describe, expect, it, vi } from "vitest"
import { isBoardRoot, normalizeLink } from "@/lib/sources/link"
import { slugsFor } from "@/lib/sources/radar"

const { save, state } = vi.hoisted(() => ({ save: vi.fn(async () => ({ id: "1", created: true })), state: { page: null as unknown, board: null as unknown } }))
vi.mock("next/server", async (real) => ({ ...(await real<object>()), after: () => {} }))
vi.mock("@/lib/db", () => ({ getDb: () => ({}) }))
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }))
vi.mock("@/lib/offer/fetch-url", async (real) => ({ ...(await real<object>()), fetchOffer: async () => state.page }))
vi.mock("@/lib/sources/detect", () => ({ detectBoard: async () => state.board }))
vi.mock("@/lib/sources/radar", async (real) => ({ ...(await real<object>()), findCompanyBoard: async () => null }))
vi.mock("@/lib/sources/companies", async (real) => ({ ...(await real<object>()), listCompanies: async () => [] }))
vi.mock("@/lib/sources/follows", () => ({ followedIds: async () => new Set<string>() }))
vi.mock("@/lib/sources/learn", () => ({ learnFromLinks: async () => [] }))
vi.mock("@/lib/tracking/store", () => ({ saveTrackedOffer: save, checkOne: vi.fn() }))

const { POST } = await import("@/app/api/link/route")
const post = async (url: string) => (await POST(new Request("http://x/api/link", { method: "POST", body: JSON.stringify({ url }) }))).json()

describe("enlaces", () => {
  it("una búsqueda de LinkedIn con oferta abierta es esa oferta", () => {
    expect(normalizeLink("https://www.linkedin.com/jobs/search/?currentJobId=123")).toBe("https://www.linkedin.com/jobs/view/123")
    expect(normalizeLink("acme.com/empleo")).toBe("https://acme.com/empleo")
  })
  it("distingue la portada de un tablero de una oferta suelta", () => {
    expect(isBoardRoot("https://jobs.lever.co/acme")).toBe(true)
    expect(isBoardRoot("https://acme.teamtailor.com/jobs")).toBe(true)
    expect(isBoardRoot("https://jobs.lever.co/acme/abc-123")).toBe(false)
    expect(isBoardRoot("https://acme.com/empleo")).toBe(false)
  })
  it("el radar prueba el nombre junto y con guiones, sin la razón social", () => {
    expect(slugsFor("Mercado Libre S.A.S.")).toEqual(["mercadolibre", "mercado-libre"])
  })
})

describe("/api/link", () => {
  beforeEach(() => {
    save.mockClear()
    state.board = null
  })
  it("una oferta se guarda", async () => {
    state.page = { text: "Requisitos\n" + "Experiencia con Figma y diseño de producto. ".repeat(8), method: "json-ld", title: "Product Designer", company: "Acme" }
    expect(await post("https://www.linkedin.com/jobs/view/123")).toMatchObject({ kind: "offer", title: "Product Designer", company: "Acme", suggestion: null })
    expect(save).toHaveBeenCalledOnce()
  })
  it("una publicación de LinkedIn que busca personal se guarda sin el identificador de quien la compartió", async () => {
    state.page = { method: "readability", title: "todo el texto", finalUrl: "https://www.linkedin.com/posts/ana-share-1?rcm=abc", text: "¡Buscamos Diseñador/a UX/UI para Acme!\nEn Acme estamos creciendo. " + "Manejo de Figma y diseño responsive. ".repeat(6) }
    expect(await post("https://lnkd.in/p/x")).toMatchObject({ kind: "offer", title: "Diseñador/a UX/UI", company: "Acme" })
    expect(save).toHaveBeenCalledWith(expect.anything(), "u1", expect.objectContaining({ url: "https://www.linkedin.com/posts/ana-share-1" }))
  })
  it("la página de una empresa no guarda nada: se ofrece seguirla", async () => {
    state.page = { text: "Trabaja con nosotros" }
    state.board = { ats: "workable", token: "1", name: "Acme", total: 2, sector: 1, samples: [] }
    expect(await post("acme.com/empleo")).toMatchObject({ kind: "company", followed: false })
    expect(save).not.toHaveBeenCalled()
  })
  it("si no es ni oferta ni empresa, lo dice", async () => {
    state.page = { text: "Hola" }
    expect((await post("acme.com/blog")).error).toContain("pega su texto")
  })
})
