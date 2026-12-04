import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FormProvider, useForm } from "react-hook-form"
import { SummaryGroupsField } from "@/components/cv/summary-groups-field"
import { mergeCv } from "@/lib/cv/merge"
import { cvSchema, type CV } from "@/lib/schemas/cv"

function Harness({ initial }: { initial: CV }) {
  const form = useForm<CV>({ defaultValues: initial })
  return (
    <FormProvider {...(form as unknown as Parameters<typeof FormProvider>[0])}>
      <SummaryGroupsField />
    </FormProvider>
  )
}

describe("descripciones del resumen", () => {
  it("un perfil de antes se ve como una sola descripción, sin selector; con varias aparece el selector", () => {
    const old = cvSchema.parse({ header: { fullName: "Ana" }, summary: "Diseñadora de producto." })
    const html = renderToStaticMarkup(<Harness initial={old} />)
    expect(html).toContain("Diseñadora de producto.")
    expect(html).toContain("Descripciones del resumen") // el menú «⋯»
    expect(html).not.toContain("la que usa tu CV") // sin selector con una sola
    const many = cvSchema.parse({ header: { fullName: "Ana" }, summary: "B", summaryGroups: ["A", "B"], summaryGroupNames: ["Corto", "Largo"], summaryActive: 1 })
    const h2 = renderToStaticMarkup(<Harness initial={many} />)
    expect(h2).toContain("la que usa tu CV")
    expect(h2).toContain(">B</textarea>")
  })
  it("«Llenar con tu CV» no pisa tus descripciones y lo que completa entra también en la que está en uso", () => {
    const base = cvSchema.parse({ header: { fullName: "Ana" }, summary: "Mía", summaryGroups: ["Mía", "Otra"], summaryActive: 0 })
    const incoming = cvSchema.parse({ header: { fullName: "Ana" }, summary: "Del CV subido" })
    expect(mergeCv(base, incoming).summaryGroups).toEqual(["Mía", "Otra"])
    const empty = cvSchema.parse({ header: { fullName: "Ana" }, summary: "", summaryGroups: ["", "Otra"], summaryActive: 0 })
    const m = mergeCv(empty, incoming)
    expect(m.summary).toBe("Del CV subido")
    expect(m.summaryGroups).toEqual(["Del CV subido", "Otra"])
  })
})

import { countText } from "@/components/cv/word-count"
describe("contador de palabras", () => {
  it("cuenta palabras y caracteres, con saltos de línea y espacios repetidos", () => {
    expect(countText("")).toEqual({ words: 0, chars: 0 })
    expect(countText("  Hola   mundo\n\nde  nuevo ")).toEqual({ words: 4, chars: 26 })
  })
  it("el resumen muestra el contador bajo el campo", () => {
    const cv = cvSchema.parse({ header: { fullName: "Ana" }, summary: "Diseñadora de producto." })
    const html = renderToStaticMarkup(<Harness initial={cv} />)
    expect(html).toContain("3 palabras")
    expect(html).toContain('id="summary-count"')
  })
})
