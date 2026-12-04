import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FormProvider, useForm } from "react-hook-form"
import { CompanyExperienceFields } from "@/components/cv/company-experience-fields"
import { formatPicked, monthToOpen } from "@/components/cv/date-field"
import { withGroupIds } from "@/lib/cv/company-groups"
import { buildAtsDoc } from "@/lib/ats/model"
import { cvSchema, type CV } from "@/lib/schemas/cv"

function Harness({ initial }: { initial: CV }) {
  const form = useForm<CV>({ defaultValues: initial })
  return (
    <FormProvider {...(form as unknown as Parameters<typeof FormProvider>[0])}>
      <CompanyExperienceFields />
    </FormProvider>
  )
}
const r = (company: string, role: string, startDate: string, endDate?: string) => ({ company, role, startDate, endDate, bullets: ["Hice algo."] })
const base = cvSchema.parse({ header: { fullName: "Ana" }, experience: [r("Itti", "Senior", "2025", "Actual"), r("Itti", "Semi", "2023", "2025"), r("Gopass", "Diseñadora", "2021", "2023")] })

describe("experiencia por empresa", () => {
  it("una fila por empresa, con sus cargos como filas plegables cuando son varios", () => {
    const html = renderToStaticMarkup(<Harness initial={withGroupIds(base)} />)
    expect(html.match(/Mover (Itti|Gopass) \(arrastra/g)).toHaveLength(2) // una asa por empresa: Itti (2 cargos) y Gopass (1)
    expect(html).toContain("2 cargos")
    expect(html).toContain("1 cargo")
    expect(html).toContain("Senior · Semi") // los cargos de la empresa, en su fila cerrada
    expect(html).toContain("Agregar empresa")
    expect(html.match(/Quitar el cargo/g)).toHaveLength(2) // solo la empresa con 2 cargos tiene filas de cargo (con botón de quitar)
    expect(html).toContain("Opciones de Itti")
  })
  it("un perfil vacío invita a agregar la primera empresa", () => {
    const html = renderToStaticMarkup(<Harness initial={cvSchema.parse({ header: { fullName: "Ana" } })} />)
    expect(html).toContain("Nada por aquí todavía.")
    expect(html).toContain("Agregar empresa")
  })
  it("las fechas del calendario se guardan como MM/AAAA (o solo el año) y el calendario abre en la fecha escrita", () => {
    expect(formatPicked(new Date(2025, 7, 14), "month")).toBe("08/2025")
    expect(formatPicked(new Date(2017, 0, 1), "year")).toBe("2017")
    expect(monthToOpen("2024-08").getFullYear()).toBe(2024)
    expect(monthToOpen("2024-08").getMonth()).toBe(7)
    expect(monthToOpen("Mar 2021").getMonth()).toBe(2)
  })
  it("los cargos de una empresa seguidos salen agrupados en el CV con «Agrupados» y repetidos con «Separados»", () => {
    const cv = withGroupIds(base)
    const grouped = buildAtsDoc(cv, { groupRoles: true }).sections.find((s) => s.key === "experience")!.blocks
    expect(grouped.filter((b) => b.kind === "entry" && b.indent)).toHaveLength(2)
    const separate = buildAtsDoc(cv, { groupRoles: false }).sections.find((s) => s.key === "experience")!.blocks
    expect(separate.filter((b) => b.kind === "entry" && b.indent)).toHaveLength(0)
  })
})

describe("errores del formulario en español", () => {
  it("los mensajes de zod salen en español", async () => {
    const { spanishFormError } = await import("@/lib/cv/form-errors")
    expect(spanishFormError({ code: "too_small", origin: "string", minimum: 1 })).toBe("Este campo es obligatorio.")
    expect(spanishFormError({ code: "too_big", origin: "string", maximum: 10000 })).toContain("Máximo")
    expect(spanishFormError({ code: "custom" })).toBeUndefined()
    const r = cvSchema.safeParse({ header: { fullName: "Ana" }, experience: [{ company: "X", role: "", startDate: "", bullets: [] }] }, { error: spanishFormError })
    expect(r.success ? "" : r.error.issues[0].message).toBe("Este campo es obligatorio.")
  })
})

describe("filas plegables con movimiento", () => {
  it("cerradas, su contenido sigue montado pero oculto (inert) y las abiertas no", () => {
    const html = renderToStaticMarkup(<Harness initial={withGroupIds(cvSchema.parse({ header: { fullName: "Ana" }, experience: [r("Itti", "Senior", "2025"), r("Gopass", "Diseñadora", "2021")] }))} />)
    expect(html).toContain('aria-hidden="true"') // empresas cerradas
    expect(html).toContain("inert")
    expect(html).toContain("Empresa") // los campos siguen en el DOM (la tarjeta de avance puede llegar a ellos)
  })
})
