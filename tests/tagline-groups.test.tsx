import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FormProvider, useForm } from "react-hook-form"
import { TaglineGroupsField } from "@/components/cv/tagline-groups-field"
import { fullHeadline } from "@/lib/cv/headline"
import { mergeCv } from "@/lib/cv/merge"
import { cvSchema, type CV } from "@/lib/schemas/cv"

function Harness({ initial }: { initial: CV }) {
  const form = useForm<CV>({ defaultValues: initial })
  return (
    <FormProvider {...(form as unknown as Parameters<typeof FormProvider>[0])}>
      <TaglineGroupsField />
    </FormProvider>
  )
}

describe("grupos de titulares", () => {
  it("un perfil de antes aparece como un grupo en uso; con grupos guardados se ven todos y el activo está marcado", () => {
    const old = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Design Systems"] } })
    const html = renderToStaticMarkup(<Harness initial={old} />)
    expect(html).toContain("Grupo 1")
    expect(html).toContain("En uso")
    expect(html).toContain("Design Systems")
    expect(html).toContain("Nuevo grupo")
    const many = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Producto"], taglineGroups: [["Diseño"], ["Producto"]], taglineActive: 1 } })
    const h2 = renderToStaticMarkup(<Harness initial={many} />)
    expect(h2).toContain("Grupo 2")
    expect(h2).toContain("Quitar Grupo 1")
    expect(h2).toContain('aria-label="Usar Grupo 2"')
    expect(h2).toContain('aria-label="Grupo al que se agrega"') // un solo campo y un selector del grupo destino
    const named = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Diseño"], taglineGroups: [["Diseño"], ["Producto"]], taglineGroupNames: ["Diseño", "Producto"], taglineActive: 0 } })
    expect(renderToStaticMarkup(<Harness initial={named} />)).toContain('value="Producto"')
  })
  it("el esquema guarda los grupos y el CV usa el grupo en uso", () => {
    const cv = cvSchema.parse({ header: { fullName: "Ana", headline: "Diseñadora", taglines: ["Producto", "Estrategia"], taglineGroups: [["Diseño", "Figma"], ["Producto", "Estrategia"]], taglineActive: 1 } })
    expect(fullHeadline(cv.header)).toBe("Diseñadora | Producto | Estrategia")
    expect(cv.header.taglineGroups).toHaveLength(2)
  })
  it("«Llenar con tu CV» no pisa los grupos que ya tienes", () => {
    const base = cvSchema.parse({ header: { fullName: "Ana", taglines: ["A"], taglineGroups: [["A"], ["B"]], taglineActive: 0 } })
    const incoming = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Z"] } })
    expect(mergeCv(base, incoming).header.taglineGroups).toEqual([["A"], ["B"]])
  })
})
