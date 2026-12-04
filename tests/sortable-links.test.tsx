import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FormProvider, useForm } from "react-hook-form"
import { ContactFields } from "@/components/cv/section-fields"
import { findMove } from "@/components/cv/form-parts"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import { buildAtsDoc } from "@/lib/ats/model"

function Harness({ initial }: { initial: CV }) {
  const form = useForm<CV>({ defaultValues: initial })
  return (
    <FormProvider {...(form as unknown as Parameters<typeof FormProvider>[0])}>
      <ContactFields />
    </FormProvider>
  )
}

describe("ordenar los enlaces", () => {
  it("cada enlace tiene su asa para arrastrar (y mover con el teclado)", () => {
    const cv = cvSchema.parse({ header: { fullName: "Ana", links: [{ label: "LinkedIn", url: "linkedin.com/in/ana" }, { label: "Behance", url: "behance.net/ana" }] } })
    const html = renderToStaticMarkup(<Harness initial={cv} />)
    expect(html).toContain("Mover enlace 1")
    expect(html).toContain("Mover enlace 2")
  })
  it("detecta qué entrada se movió y a dónde", () => {
    expect(findMove(["a", "b", "c"], ["a", "b", "c"])).toBeNull()
    expect(findMove(["a", "b", "c"], ["b", "a", "c"])).toEqual({ from: 1, to: 0 })
    expect(findMove(["a", "b", "c"], ["a", "c", "b"])).toEqual({ from: 2, to: 1 })
    expect(findMove(["a", "b", "c"], ["c", "a", "b"])).toEqual({ from: 2, to: 0 })
  })
  it("el orden de los enlaces es el orden en la línea de contacto del CV", () => {
    const base = { header: { fullName: "Ana", email: "ana@mail.com", links: [{ label: "A", url: "https://a.com" }, { label: "B", url: "https://b.com" }] }, experience: [{ company: "X", role: "Y", startDate: "2020", bullets: [] }] }
    expect(buildAtsDoc(cvSchema.parse(base)).contact).toBe("ana@mail.com | a.com | b.com")
    expect(buildAtsDoc(cvSchema.parse({ ...base, header: { ...base.header, links: [...base.header.links].reverse() } })).contact).toBe("ana@mail.com | b.com | a.com")
  })
})
