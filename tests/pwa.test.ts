import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { NAV_VIEWS } from "@/components/layout/nav-views"
import { config } from "@/proxy"

describe("app instalable (PWA)", () => {
  it("la barra inferior cabe en 320 px: cuatro vistas principales y el resto en «Más»", () => {
    expect(NAV_VIEWS.filter((v) => v.primary).map((v) => v.id)).toEqual(["ofertas", "guardados", "avisos", "fuentes"])
    expect(NAV_VIEWS.filter((v) => !v.primary).map((v) => v.id)).toEqual(["registros"])
  })
  it("sin conexión se muestra una página estática en español, que el servidor no pide iniciar sesión para servir", () => {
    const html = readFileSync("public/offline.html", "utf8")
    expect(html).toContain('lang="es"')
    expect(html).toContain("Sin conexión")
    expect(html).toContain("Reintentar")
    expect(new RegExp(config.matcher[0]).test("/offline.html")).toBe(false)
  })
  it("el service worker solo guarda la página sin conexión (nunca datos de la persona)", () => {
    const sw = readFileSync("public/sw.js", "utf8")
    expect(sw).toContain("/offline.html")
    expect(sw).toContain('event.request.mode !== "navigate"')
    expect(sw).not.toMatch(/cache\.put|addAll/)
  })
})
