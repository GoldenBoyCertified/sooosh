import { describe, expect, it } from "vitest"
import manifest from "@/app/manifest"

describe("manifiesto de la app instalable", () => {
  const m = manifest()
  it("es una app independiente, en español y con íconos de 192 y 512", () => {
    expect(m.display).toBe("standalone")
    expect(m.lang).toBe("es")
    expect(m.start_url).toBe("/")
    expect(m.icons?.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]))
  })
  it("sus atajos apuntan a rutas internas de este mismo origen", () => {
    for (const s of m.shortcuts ?? []) expect(s.url.startsWith("/")).toBe(true)
  })
})
