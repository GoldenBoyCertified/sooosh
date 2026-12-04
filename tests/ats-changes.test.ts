import { describe, expect, it } from "vitest"
import { describeChanges } from "@/lib/ats/changes"
import { buildAtsDoc } from "@/lib/ats/model"
import { SAMPLE_CV } from "@/lib/ats/sample-cv"

describe("qué cambiamos", () => {
  it("sin nada agregado, no inventa cambios de contenido", () => {
    const plain = buildAtsDoc(SAMPLE_CV)
    const out = describeChanges(SAMPLE_CV, plain, plain)
    expect(out.some((c) => c.includes("recuperamos"))).toBe(false)
    expect(out.some((c) => c.includes("escribimos"))).toBe(false)
  })
  it("dice que el resumen lo escribió la IA cuando el CV no traía uno", () => {
    const cv = { ...SAMPLE_CV, summary: "" }
    const doc = buildAtsDoc(cv, { summary: "Diseñador con experiencia." })
    expect(describeChanges(cv, doc, buildAtsDoc(cv))[0]).toMatch(/lo escribimos con IA/)
  })
})
