import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { CV } from "@/lib/schemas/cv"

const cv = { header: { fullName: "Ana Pérez", links: [] }, experience: [], education: [], skills: [], languages: [], projects: [] } as unknown as CV

async function render(profile: { cv: CV } | null, emails = ["candidatos@consultoravos.com", "rrhh@consultoravos.com"]) {
  vi.resetModules()
  vi.doMock("@/lib/profile/search-profile", () => ({ useSearchProfile: () => profile }))
  vi.doMock("@/components/ui/drawer", () => {
    const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>
    return { Drawer: Pass, DrawerContent: Pass, DrawerHeader: Pass, DrawerFooter: Pass, DrawerTitle: Pass, DrawerDescription: Pass, DRAWER_BODY: "" }
  })
  const { ApplyEmailPanel } = await import("@/components/jobs/apply-email-panel")
  return renderToStaticMarkup(<ApplyEmailPanel open onOpenChange={() => {}} job={{ title: "Diseñador/a UX/UI", company: "Vos Consultora" }} emails={emails} covered={[]} />)
}

afterEach(() => vi.doUnmock("@/lib/profile/search-profile"))

describe("panel de correo", () => {
  it("paso 1: muestra los correos detectados y el progreso de 4 pasos", async () => {
    const html = await render({ cv })
    expect(html).not.toContain("Paso 1 de 4")
    expect(html).toContain("Elige el destinatario")
    expect(html).toContain("Los correos salen de la oferta; puedes agregar otro si hace falta.")
    expect(html).not.toContain("Encontramos estos correos")
    expect(html).toContain("candidatos@consultoravos.com")
    expect(html).toContain("rrhh@consultoravos.com")
    // Solo se ve el paso actual: los siguientes se revelan al avanzar.
    expect(html).toContain("Destinatario")
    for (const s of ["Asunto", "Cuerpo", "Listo"]) expect(html).not.toContain(`>${s}<`)
    expect(html).not.toContain('role="progressbar"')
    expect(html).toContain('aria-current="step"')
  })
  it("paso 1: permite agregar otro correo a mano", async () => {
    const html = await render({ cv })
    expect(html).toContain("Agregar otro correo")
    expect(html).toContain('id="mail-add"')
    expect(html).toContain('type="email"')
  })
  it("sin CV pide cargarlo y no inventa nada", async () => {
    const html = await render(null)
    expect(html).toContain("Primero llena «Your resume»")
    expect(html).not.toContain("candidatos@consultoravos.com")
  })
})

describe("paso «Cuerpo»", () => {
  it("normalizeUrl acepta direcciones web y rechaza lo demás", async () => {
    const { normalizeUrl } = await import("@/components/jobs/use-email-body")
    expect(normalizeUrl("miportafolio.com")).toBe("https://miportafolio.com")
    expect(normalizeUrl("http://ana.design/work/")).toBe("http://ana.design/work")
    for (const bad of ["", "hola", "ana@x.com", "ftp://x.com", "mi sitio.com", "javascript:alert(1)"]) expect(normalizeUrl(bad)).toBeNull()
  })
})
