import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import { SettingsHub } from "@/components/settings/settings-hub"

describe("Ajustes como lista de filas", () => {
  const groups = [
    { label: "Tú", description: "Tus datos.", rows: [{ id: "a", title: "Tu perfil", description: "d", summary: "Chile", panel: <p>CONTENIDO-PERFIL</p> }, { id: "b", title: "Banco de historias", description: "d", href: "/historias" }] },
    { label: "Conectar", description: "Tus conexiones.", rows: [{ id: "c", title: "Extensión", description: "d", panel: <p>CONTENIDO-EXT</p> }] },
  ]
  it("muestra grupos y filas con su dato, y NO dibuja el contenido de ninguna hasta abrirla", () => {
    const html = renderToStaticMarkup(<SettingsHub groups={groups} />)
    for (const t of ["Tú", "Tus datos.", "Conectar", "Tu perfil", "Banco de historias", "Extensión", "Chile"]) expect(html).toContain(t)
    expect(html).not.toContain("CONTENIDO-PERFIL")
    expect(html).not.toContain("CONTENIDO-EXT")
    expect(html).toContain('href="/historias"')
  })
  it("Ajustes ya no pone secciones abiertas ni la administración a la vista de todos", () => {
    const src = readFileSync("components/settings/settings-content.tsx", "utf8")
    expect(src).not.toContain("<SettingsSection")
    expect(src).toContain("isAdminEmail(user.email)")
  })
})
