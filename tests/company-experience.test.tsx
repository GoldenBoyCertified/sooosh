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
  it("una tarjeta por empresa, con los cargos de cada una adentro", () => {
    const html = renderToStaticMarkup(<Harness initial={withGroupIds(base)} />)
    expect(html.match(/Mover la empresa/g)).toHaveLength(2) // Itti (2 cargos) y Gopass (1)
    expect(html).toContain("Cargo 1")
    expect(html).toContain("Cargo 2")
    expect(html).toContain("Agregar cargo")
    expect(html).toContain("Agregar empresa")
    expect(html).toContain("Quitar el cargo 1") // solo en la empresa con 2 cargos
    expect(html.match(/Quitar el cargo/g)).toHaveLength(2)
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
