import { describe, expect, it } from "vitest"
import { fetchWorkable } from "@/lib/sources/adapters/workable"
import { isRateLimited } from "@/lib/sources/types"

describe("Workable pide esperar", () => {
  it("se reconoce como limitada, no como error de la empresa", async () => {
    const fetchImpl = (async () => new Response("", { status: 429 })) as unknown as typeof fetch
    const error = await fetchWorkable("acme", undefined, { fetchImpl }).catch((e: Error) => e.message)
    expect(isRateLimited(error as string)).toBe(true)
  })
})
