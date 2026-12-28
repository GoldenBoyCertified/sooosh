import { readFileSync, existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import manifest from "@/app/manifest"
import { SPLASH } from "@/lib/pwa-splash"
import { API_POLICY } from "@/lib/auth/api-policy"

const root = process.cwd()
const png = (p: string) => {
  const b = readFileSync(path.join(root, p))
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] }
}

describe("la app instalable (PWA)", () => {
  const m = manifest()
  it("el manifiesto cumple lo que piden Chrome, Android e iOS", () => {
    expect(m).toMatchObject({ display: "standalone", scope: "/", start_url: "/ofertas", lang: "es", name: "Sooosh", short_name: "Sooosh", background_color: "#0a0a0a", theme_color: "#0a0a0a" })
    expect(m.id).toBe("/")
    const sizes = (m.icons ?? []).map((i) => `${i.sizes}:${i.purpose ?? "any"}`)
    expect(sizes).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]))
  })
  it("cada ícono del manifiesto existe, mide lo que dice y NO es transparente (fondo blanco)", () => {
    for (const i of m.icons ?? []) {
      const file = `public${i.src}`
      expect(existsSync(path.join(root, file)), file).toBe(true)
      const { w, h, colorType } = png(file)
      expect(`${w}x${h}`).toBe(i.sizes)
      expect([0, 2], `${file} sin canal alfa`).toContain(colorType)
    }
  })
  it("el ícono de iOS es de 180 px, cuadrado y sin transparencia", () => {
    expect(png("app/apple-icon.png")).toMatchObject({ w: 180, h: 180 })
    expect([0, 2]).toContain(png("app/apple-icon.png").colorType)
  })
  it("cada pantalla de arranque de iOS existe", () => {
    expect(SPLASH.length).toBeGreaterThanOrEqual(11)
    for (const s of SPLASH) expect(existsSync(path.join(root, "public", s.url)), s.url).toBe(true)
  })
  it("el aviso de versión nueva consulta una ruta con sesión", () => {
    expect(API_POLICY.find((r) => r.route === "/api/version")?.access).toBe("sesion")
  })
})
