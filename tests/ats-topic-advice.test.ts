import { beforeEach, describe, expect, it, vi } from "vitest"

const gen = vi.fn()
vi.mock("@/lib/ai", () => ({ getProvider: () => ({ generateStructured: gen }) }))

import { adviseTopic } from "@/lib/ats/topic-advice"
import { topicSummary } from "@/lib/ats/verify"

const issues = [{ title: "Resumen de 2–4 frases y hasta ~4 líneas", detail: "Tiene 6 líneas.", fix: "Acorta el resumen a 2–4 frases." }]

describe("explícame cómo mejorarlo", () => {
  beforeEach(() => gen.mockReset())
  it("usa la IA local cuando responde y no inventa cifras", async () => {
    gen.mockResolvedValue({ data: { advice: "Tu resumen tiene 6 líneas; acórtalo a unas 4 para que un ATS lo lea bien." } })
    expect((await adviseTopic({ label: "Resumen", issues })).source).toBe("ia")
  })
  it("descarta el consejo con una cifra que no está en las reglas", async () => {
    gen.mockResolvedValue({ data: { advice: "Tu resumen tiene 12 líneas y 30 palabras de más; acórtalo mucho." } })
    const r = await adviseTopic({ label: "Resumen", issues })
    expect(r.source).toBe("reglas")
    expect(r.advice).toContain("Acorta el resumen")
  })
  it("con una respuesta inválida devuelve el texto de las reglas", async () => {
    gen.mockResolvedValue({ data: { advice: "corto" } }) // respuesta inválida (muy corta): cae al texto de las reglas
    expect((await adviseTopic({ label: "Resumen", issues })).source).toBe("reglas")
  })
  it("el tópico trae las reglas que fallan", () => {
    const t = topicSummary([{ id: "ATS-S3", weight: "M", status: "fail", title: "Resumen corto", detail: "6 líneas", fix: "Acórtalo" }])
    expect(t[0].issues).toEqual([{ title: "Resumen corto", detail: "6 líneas", fix: "Acórtalo" }])
  })
})
