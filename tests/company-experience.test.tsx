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

describe("cada cargo con su propia empresa y descripción", () => {
  it("el formulario trae empresa, ubicación y descripción en cada cargo", () => {
    const grupo = withGroupIds(cvSchema.parse({ header: { fullName: "Ana" }, experience: [{ ...r("Itti Paraguay", "Senior", "2025", "Actual"), description: "Empresa de producto digital.", groupId: "g1" }, { ...r("Itti Colombia", "Semi", "2022", "2025"), groupId: "g1" }] }))
    const html = renderToStaticMarkup(<Harness initial={grupo} />)
    expect(html).toContain("Itti Paraguay · Itti Colombia") // la fila junta las empresas del grupo
    expect(html.match(/name="experience\.\d\.company"/g)).toHaveLength(2) // cada cargo con su empresa
    expect(html.match(/name="experience\.\d\.description"/g)).toHaveLength(2)
    expect(html).toContain("Descripción de la empresa")
  })
  it("la descripción sale bajo el cargo en el CV y cada empresa se respeta (agrupados solo si el nombre es igual)", () => {
    const cv = withGroupIds(cvSchema.parse({ header: { fullName: "Ana" }, experience: [{ ...r("Itti Paraguay", "Senior", "2025", "Actual"), description: "Empresa de producto digital." }, r("Itti Colombia", "Semi", "2022", "2025")] }))
    const blocks = buildAtsDoc(cv, { groupRoles: true }).sections.find((s) => s.key === "experience")!.blocks
    const heads = blocks.flatMap((b) => (b.kind === "entry" ? [b.head] : []))
    expect(heads[0]).toContain("Itti Paraguay")
    expect(heads[1]).toContain("Itti Colombia") // otro nombre: no se agrupa
    expect(blocks[0].kind === "entry" && blocks[0].lines).toEqual(["Empresa de producto digital."])
  })
})

describe("descripción del grupo", () => {
  it("un grupo con descripción tiene su campo dentro de la fila (no una tercera línea en la fila cerrada); el menú ofrece editarla", () => {
    const cv = withGroupIds(cvSchema.parse({ header: { fullName: "Ana" }, experience: [{ ...r("Ueno bank", "Senior", "2025", "Actual"), groupId: "g1", groupDescription: "Grupo bancario con operaciones en Paraguay." }, { ...r("Itti", "Semi", "2022", "2025"), groupId: "g1", groupDescription: "Grupo bancario con operaciones en Paraguay." }] }))
    const html = renderToStaticMarkup(<Harness initial={cv} />)
    expect(html).not.toContain('truncate text-xs text-muted-foreground/70') // la fila cerrada ya no lleva una tercera línea
    expect(html).toContain("Descripción del grupo") // el campo, ya visible porque hay texto
  })
  it("sin descripción el campo no se muestra hasta que se pide desde el menú", () => {
    const html = renderToStaticMarkup(<Harness initial={withGroupIds(base)} />)
    expect(html).not.toContain("Descripción del grupo")
  })
})

describe("empresa global del grupo", () => {
  const two = (extra: object) => withGroupIds(cvSchema.parse({ header: { fullName: "Ana" }, experience: [{ ...r("Ueno bank", "Senior", "2025", "Actual"), location: "Paraguay", groupId: "g1", ...extra }, { ...r("Monchis", "Semi", "2022", "2025"), groupId: "g1", ...extra }] }))
  it("la fila muestra el nombre global del grupo y no las empresas de sus cargos", () => {
    const html = renderToStaticMarkup(<Harness initial={two({ groupName: "Grupo Itti" })} />)
    expect(html).toContain("Grupo Itti")
    expect(html).not.toContain("Ueno bank · Monchis")
    expect(html).toContain("Empresa global del grupo")
  })
  it("sin nombre global, la fila junta las empresas de los cargos (y la ubicación)", () => {
    const html = renderToStaticMarkup(<Harness initial={two({})} />)
    expect(html).toContain("Ueno bank · Monchis")
    expect(html).toContain("Empresa global del grupo") // con 2 cargos el campo está disponible
  })
  it("con un solo cargo no se pide un nombre global", () => {
    expect(renderToStaticMarkup(<Harness initial={withGroupIds(base)} />).match(/Empresa global del grupo/g)).toHaveLength(1) // solo el grupo de Itti (2 cargos)
  })
})

describe("el grupo con empresa global en el CV", () => {
  const cv = withGroupIds(cvSchema.parse({
    header: { fullName: "Ana" },
    experience: [
      { ...r("Ueno bank", "Senior", "2025", "Actual"), location: "Paraguay", groupId: "g1", groupName: "ITTI S.A.E.C.A", groupDescription: "Empresa tecnológica paraguaya." },
      { ...r("Monchis", "Semi", "2022", "2025"), location: "Paraguay", groupId: "g1", groupName: "ITTI S.A.E.C.A", groupDescription: "Empresa tecnológica paraguaya." },
      r("Gopass", "Diseñadora", "2020", "2022"),
    ],
  }))
  const blocks = (groupRoles: boolean) => buildAtsDoc(cv, { groupRoles }).sections.find((s) => s.key === "experience")!.blocks.flatMap((b) => (b.kind === "entry" ? [b] : []))
  it("con «Agrupados»: encabezado con la empresa global y su descripción, y cada cargo sangrado con su propia empresa", () => {
    const b = blocks(true)
    expect(b[0].head).toBe("ITTI S.A.E.C.A")
    expect(b[0].indent).toBeUndefined()
    expect(b[0].lines).toEqual(["Empresa tecnológica paraguaya."])
    expect(b[1].head).toMatch(/^Senior — Ueno bank, Paraguay \| 2025 – /)
    expect(b[1].indent).toBe(true)
    expect(b[2].head).toBe("Semi — Monchis, Paraguay | 2022 – 2025")
    expect(b[2].indent).toBe(true)
    expect(b[3].head).toContain("Gopass") // otra empresa: sin sangría
    expect(b[3].indent).toBeUndefined()
  })
  it("con «Separados»: cada cargo sale como siempre, sin imprimir el nombre global ni su descripción", () => {
    const b = blocks(false)
    expect(b.map((x) => x.head).join(" / ")).not.toContain("ITTI")
    expect(b.some((x) => x.indent)).toBe(false)
    expect(b[0].head).toContain("Ueno bank")
  })
})

import { isYearOnly } from "@/components/cv/date-field"
describe("fechas con solo el año", () => {
  it("avisa cuando una fecha trae solo el año (falta el mes) y no con mes ni con «Actual»", () => {
    expect(isYearOnly("2021")).toBe(true)
    expect(isYearOnly("08/2021")).toBe(false)
    expect(isYearOnly("2021-08")).toBe(false)
    expect(isYearOnly("Mar 2021")).toBe(false)
    expect(isYearOnly("Actual")).toBe(false)
    expect(isYearOnly("")).toBe(false)
  })
})
