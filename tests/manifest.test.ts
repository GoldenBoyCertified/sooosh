import { existsSync } from "node:fs"
import { describe, expect, it } from "vitest"
import manifest from "@/app/manifest"

describe("manifiesto de la app instalable", () => {
  const m = manifest()
  it("es una app independiente, en español y con íconos de 192 y 512", () => {
    expect(m.display).toBe("standalone")
    expect(m.lang).toBe("es")
    expect(m.start_url).toBe("/ofertas")
    expect(m.id).toBe("/")
    expect(m.icons?.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]))
  })
  it("sus atajos apuntan a rutas internas de este mismo origen", () => {
    for (const s of m.shortcuts ?? []) expect(s.url.startsWith("/")).toBe(true)
  })
  it("todos los íconos existen, y hay uno «maskable» (Android lo recorta en círculo o gota)", () => {
    for (const i of m.icons ?? []) expect(existsSync(`public${i.src}`), i.src).toBe(true)
    expect(m.icons?.some((i) => i.purpose === "maskable")).toBe(true)
    expect(m.icons?.some((i) => i.purpose === "any")).toBe(true)
  })
  it("aparece en «Compartir» de Android y entrega el enlace a una ruta que sabe leerlo", async () => {
    const t = m.share_target
    expect(t?.action).toBe("/guardar")
    const { sharedLink } = await import("@/lib/share-link")
    const params = t?.params as { text?: string; url?: string }
    expect(sharedLink({ [params.url ?? ""]: "https://empresa.com/trabajo/1" })).toBe("https://empresa.com/trabajo/1")
    expect(sharedLink({ [params.text ?? ""]: "Mira esto https://empresa.com/trabajo/2 qué tal" })).toBe("https://empresa.com/trabajo/2")
  })
  it("no bloquea la orientación (tabletas y teléfonos en horizontal)", () => {
    expect(m.orientation).toBeUndefined()
  })
})
