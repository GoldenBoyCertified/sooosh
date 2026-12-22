import { afterEach, describe, expect, it, vi } from "vitest"
import { forgetShared, sharedGet } from "@/lib/client/shared-get"

afterEach(() => vi.unstubAllGlobals())
const stub = (impl: () => Promise<Response>) => { const f = vi.fn(impl); vi.stubGlobal("fetch", f); return f }

describe("sharedGet", () => {
  it("varias lecturas a la vez comparten UNA petición", async () => {
    const f = stub(async () => new Response(JSON.stringify({ n: 1 })))
    const [a, b, c] = await Promise.all([sharedGet<{ n: number }>("/api/x1"), sharedGet<{ n: number }>("/api/x1"), sharedGet<{ n: number }>("/api/x1")])
    expect(f).toHaveBeenCalledTimes(1)
    expect([a.data?.n, b.data?.n, c.data?.n]).toEqual([1, 1, 1])
  })
  it("fresh y forgetShared fuerzan una petición nueva", async () => {
    const f = stub(async () => new Response("{}"))
    await sharedGet("/api/x2"); await sharedGet("/api/x2", { fresh: true }); forgetShared("/api/x2"); await sharedGet("/api/x2")
    expect(f).toHaveBeenCalledTimes(3)
  })
  it("un fallo no se queda guardado", async () => {
    const f = stub(async () => new Response("{}", { status: 500 }))
    expect((await sharedGet("/api/x3")).ok).toBe(false)
    await Promise.resolve()
    await sharedGet("/api/x3")
    expect(f).toHaveBeenCalledTimes(2)
  })
  it("una respuesta que no es JSON devuelve data nulo sin romper", async () => {
    stub(async () => new Response("<html>"))
    expect((await sharedGet("/api/x4")).data).toBeNull()
  })
})
