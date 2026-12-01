import { describe, expect, it } from "vitest"
import { diffAdapted } from "@/lib/offer/adapt-diff"
import { tailorCv } from "@/lib/ats/tailor"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

const cv = cvSchema.parse({
  header: { fullName: "Ana" },
  summary: "Diseñadora de producto.",
  experience: [{ company: "Acme", role: "UX", startDate: "2020-01", bullets: ["Organicé la agenda del equipo", "Diseñé prototipos en Figma para el sistema de diseño"] }],
  skills: [{ items: ["Excel", "Word", "Notion", "Slack", "Zoom", "Trello", "Asana", "Jira", "Miro", "Canva", "Figma", "Design Systems"] }],
})
const offer = offerSchema.parse({ title: "Product Designer", language: "es", responsibilities: [], requirements: ["Figma", "Design Systems"], niceToHave: [], tools: ["Figma"] })

describe("qué cambió al adaptar", () => {
  it("dice qué habilidades y qué logros subieron, y no inventa nada", () => {
    const t = tailorCv(cv, offer).cv
    const d = diffAdapted(cv, t)
    expect(d.skillsUp).toEqual(expect.arrayContaining(["Figma", "Design Systems"]))
    expect(d.bulletsUp[0]).toMatchObject({ company: "Acme", text: "Diseñé prototipos en Figma para el sistema de diseño" })
    expect(d.summary.changed).toBe(false)
    expect(new Set(t.skills.flatMap((g) => g.items))).toEqual(new Set(cv.skills.flatMap((g) => g.items))) // mismos elementos
  })
  it("un resumen nuevo se ve antes y después", () => {
    const d = diffAdapted(cv, { ...cv, summary: "Diseñadora de producto con Figma." })
    expect(d.summary).toEqual({ before: "Diseñadora de producto.", after: "Diseñadora de producto con Figma.", changed: true })
  })
})
