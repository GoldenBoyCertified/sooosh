import { describe, expect, it } from "vitest"
import { fitSummary } from "@/lib/jobs/fit-summary"
import { readNdjson } from "@/lib/util/ndjson"
import { offerSchema } from "@/lib/schemas/offer"
import { cvSchema } from "@/lib/schemas/cv"

const stream = (chunks: string[]) => new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(new TextEncoder().encode(x)); c.close() } }))

describe("readNdjson", () => {
  it("entrega cada evento aunque lleguen partidos entre trozos, e ignora líneas que no son JSON", async () => {
    const got: unknown[] = []
    await readNdjson(stream(['{"t":"stage","i":0}\n{"t":"sta', 'ge","i":1}\nbasura\n', '{"t":"result"}']), (e) => got.push(e))
    expect(got).toEqual([{ t: "stage", i: 0 }, { t: "stage", i: 1 }, { t: "result" }])
  })
})

describe("fitSummary", () => {
  it("una oferta sin lo suficiente no da puntaje", () => {
    const offer = offerSchema.parse({ title: "Analista", language: "es", responsibilities: [], requirements: [], niceToHave: [], tools: [] })
    const cv = cvSchema.parse({ header: { fullName: "Ana" }, summary: "", experience: [], education: [], skills: [], languages: [] })
    expect(fitSummary(cv, offer)).toEqual({ score: null })
  })
})

describe("/api/offer con stream", () => {
  it("responde NDJSON y un texto muy corto sale como evento de error, no como cuerpo JSON", async () => {
    const { POST } = await import("@/app/api/offer/route")
    const res = await POST(new Request("http://x/api/offer", { method: "POST", body: JSON.stringify({ text: "corto", stream: true }) }))
    expect(res.headers.get("content-type")).toContain("ndjson")
    const ev: { t: string }[] = []
    await readNdjson<{ t: string }>(res, (e) => ev.push(e))
    expect(ev).toEqual([expect.objectContaining({ t: "error" })])
  })
})
