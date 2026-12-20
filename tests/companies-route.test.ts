import { beforeEach, describe, expect, it, vi } from "vitest"

const found = { ats: "workable", token: "237337", name: "Acme", total: 2, sector: 1, samples: ["Product Designer"] }
const state = { found: found as typeof found | null }
const addCompany = vi.fn(async () => ({ id: "1", created: true }))
const syncCompany = vi.fn(async () => ({ created: 1 }))
const followCompany = vi.fn(async () => {})
vi.mock("@/lib/db", () => ({ getDb: () => ({}) }))
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }))
vi.mock("@/lib/sources/directory", () => ({ companyDirectory: async () => [] }))
vi.mock("@/lib/sources/follows", () => ({ followCompany, followedIds: async () => new Set<string>(), unfollowCompany: vi.fn() }))
vi.mock("@/lib/sources/detect", () => ({ detectBoard: async () => state.found }))
vi.mock("@/lib/sources/sync", () => ({ syncCompany }))
vi.mock("@/lib/sources/companies", async (real) => ({ ...(await real<object>()), addCompany, listCompanies: async () => [] }))

const { POST } = await import("@/app/api/companies/route")
const post = (body: object) => POST(new Request("http://x/api/companies", { method: "POST", body: JSON.stringify(body) }))

describe("/api/companies", () => {
  beforeEach(() => {
    state.found = found
    addCompany.mockClear()
    syncCompany.mockClear()
  })
  it("sin confirmar solo informa", async () => {
    expect(await (await post({ url: "acme.com/empleo" })).json()).toEqual({ found, followed: false })
    expect(addCompany).not.toHaveBeenCalled()
  })
  it("al confirmar la suma y trae sus ofertas", async () => {
    expect(await (await post({ url: "acme.com/empleo", follow: true })).json()).toMatchObject({ followed: true, created: 1 })
    expect(syncCompany).toHaveBeenCalledOnce()
    expect(followCompany).toHaveBeenCalledWith({}, "u1", "1")
  })
  it("no suma una empresa sin vacantes del sector ni una página sin plataforma", async () => {
    state.found = { ...found, sector: 0 }
    expect((await post({ url: "acme.com/empleo", follow: true })).status).toBe(422)
    state.found = null
    expect((await post({ url: "acme.com/empleo", follow: true })).status).toBe(422)
    expect(addCompany).not.toHaveBeenCalled()
  })
})
