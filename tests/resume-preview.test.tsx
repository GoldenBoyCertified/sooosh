import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { FormProvider, useForm } from "react-hook-form"
import { ResumePreviewButton } from "@/components/cv/resume-preview-button"
import { completeness, hasMinimumProfile } from "@/lib/cv/completeness"
import { cvJsonBlob } from "@/lib/cv/json-export"
import { readCvJson } from "@/lib/cv/json-import"
import { emptyCv } from "@/lib/cv/merge"
import { SAMPLE_CV } from "@/lib/ats/sample-cv"
import { buildAtsDoc } from "@/lib/ats/model"
import { ADJUSTMENT_IDS } from "@/lib/ats/model"
import type { CV } from "@/lib/schemas/cv"

function Harness({ initial }: { initial: CV }) {
  const form = useForm<CV>({ defaultValues: initial })
  return (
    <FormProvider {...(form as unknown as Parameters<typeof FormProvider>[0])}>
      <ResumePreviewButton />
    </FormProvider>
  )
}

describe("vista previa y descarga de «Your resume»", () => {
  it("el botón aparece con lo mínimo (nombre y un cargo con su empresa) aunque falte el resto", () => {
    expect(renderToStaticMarkup(<Harness initial={emptyCv()} />)).not.toContain("Ver y descargar")
    const soloNombre = { ...emptyCv(), header: { ...emptyCv().header, fullName: "Ana" } }
    expect(renderToStaticMarkup(<Harness initial={soloNombre} />)).not.toContain("Ver y descargar")
    const minimo = { ...soloNombre, experience: [{ company: "Alfa", role: "Diseñadora", startDate: "", bullets: [] }] }
    expect(hasMinimumProfile(minimo)).toBe(true)
    expect(completeness(minimo).percent).toBeLessThan(100) // el perfil no está completo y aun así se puede ver
    expect(renderToStaticMarkup(<Harness initial={minimo} />)).toContain("Ver y descargar")
    expect(hasMinimumProfile({ ...soloNombre, experience: [{ company: "", role: "Diseñadora", startDate: "", bullets: [] }] })).toBe(false)
  })
  it("el JSON descargado se vuelve a importar igual", () => {
    const j = cvJsonBlob(SAMPLE_CV)
    expect(j.name).toBe("Jordan-Ellis.json")
    return j.blob.text().then((t) => {
      const r = readCvJson(t)
      expect(r.ok && r.cv).toEqual(SAMPLE_CV)
    })
  })
  it("«tal como lo escribiste»: con todos los ajustes saltados no se reescribe ni se reordena nada", () => {
    const cv = { ...SAMPLE_CV, header: { ...SAMPLE_CV.header, headline: "Ssr. Product Designer" } }
    expect(buildAtsDoc(cv, { skip: new Set(ADJUSTMENT_IDS) }).headline).toContain("Ssr. Product Designer")
    expect(buildAtsDoc(cv).headline).not.toContain("Ssr. ")
  })
})
