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
  it("con un solo grupo se ve como siempre (campo y fichas) y sin selector; con dos aparece el selector con los nombres", () => {
    const old = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Design Systems"] } })
    const html = renderToStaticMarkup(<Harness initial={old} />)
    expect(html).toContain("Design Systems")
    expect(html).toContain("Grupos de titulares") // el menú «⋯»
    expect(html).not.toContain("el que usa tu CV") // sin selector con un solo grupo
    const named = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Producto"], taglineGroups: [["Diseño"], ["Producto"]], taglineGroupNames: ["Diseño", "Producto"], taglineActive: 1 } })
    const h2 = renderToStaticMarkup(<Harness initial={named} />)
    expect(h2).toContain("el que usa tu CV") // selector del grupo (que es el que usa el CV)
    expect(h2).toContain("Producto")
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
