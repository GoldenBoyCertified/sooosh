import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import { SettingsHome } from "@/components/settings/settings-home"
import { SETTINGS_SECTIONS, settingsSection } from "@/components/settings/settings-sections"

describe("Ajustes como cuadrícula de secciones", () => {
  it("dibuja una tarjeta por sección, de a 3 por fila, cada una con su URL", () => {
    const html = renderToStaticMarkup(<SettingsHome admin={false} />)
    expect(html).toContain("grid-cols-3")
    for (const id of ["perfil", "cv", "conexiones", "avisos", "cuenta"]) expect(html).toContain(`href="/ajustes/${id}"`)
    expect(html).not.toContain("/ajustes/admin")
  })
  it("la tarjeta de administración solo aparece para administradores", () => {
    expect(renderToStaticMarkup(<SettingsHome admin />)).toContain('href="/ajustes/admin"')
  })
  it("conoce cada sección y rechaza las que no existen", () => {
    expect(SETTINGS_SECTIONS.map((s) => s.id)).toEqual(["perfil", "cv", "conexiones", "avisos", "cuenta", "admin"])
    expect(settingsSection("nada")).toBeUndefined()
  })
  it("el contenido de administración exige ser administrador", () => {
    const src = readFileSync("components/settings/settings-content.tsx", "utf8")
    expect(src).toContain("isAdminEmail(user.email)")
    expect(src).toContain("notFound()")
  })
})
