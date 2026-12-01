import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { AdaptPanel, CvChoice, type OfferAdapt } from "@/components/offers/offer-adapt"
import { cvSchema } from "@/lib/schemas/cv"

const cv = cvSchema.parse({ header: { fullName: "Ana" }, experience: [], education: [], skills: [], languages: [] })
const profile = { cv, label: "Ana", fileId: "f1", file: { name: "Ana_CV.docx", type: "DOCX", size: 14_000, readMs: 1000 }, updatedAt: "" }
const optimized = { generatedAt: "", cvStamp: "x", pdf: { name: "Ana-CV-ATS.pdf", base64: "" }, docx: { name: "Ana-CV-ATS.docx", base64: "" }, pages: 2, view: { percent: 92 } }
const adapt = (over: Partial<OfferAdapt>) => ({ profile, optimized: null, choice: "original", setChoice: () => {}, busy: false, phase: { k: "idle" }, open: false, setOpen: () => {}, run: async () => {}, useProposed: () => {}, ...over }) as unknown as OfferAdapt

describe("elegir con qué CV se adapta la oferta", () => {
  it("sin versión optimizada: solo el CV subido, con su botón de opción", () => {
    const html = renderToStaticMarkup(<CvChoice adapt={adapt({})} />)
    expect(html).toContain("Ana_CV.docx")
    expect(html.match(/role="radio"/g)).toHaveLength(1)
    expect(html).not.toContain("Optimizado")
  })
  it("con versión optimizada: se duplica la tarjeta con la etiqueta «Optimizado · 92 %» y su botón de opción", () => {
    const html = renderToStaticMarkup(<CvChoice adapt={adapt({ optimized: optimized as never, choice: "ats" })} />)
    expect(html.match(/role="radio"/g)).toHaveLength(2)
    expect(html).toContain("Ana-CV-ATS.pdf")
    expect(html).toContain("Optimizado")
    expect(html).toContain("92 %")
  })
})

describe("el avance de adaptar", () => {
  it("muestra las etapas con su porcentaje mientras trabaja y el enlace «Detalle del análisis» al terminar", () => {
    const working = renderToStaticMarkup(<AdaptPanel adapt={adapt({ phase: { k: "working", stage: 1 } })} />)
    expect(working).toContain("Ordenando tu CV según la oferta")
    expect(working).toContain("Probando versiones del resumen con IA local")
    expect(working).toContain("%")
    const done = renderToStaticMarkup(<AdaptPanel adapt={adapt({ phase: { k: "done", confirmed: true, added: [], edits: [], r: {} as never, before: { score: 58 }, after: { score: 71 } } })} />)
    expect(done).toContain("Detalle del análisis")
    expect(done).toContain("58 % → 71 %")
  })
})

describe("el panel «Detalle del análisis» no se desborda", () => {
  it("las frases largas (requisitos completos) van como lista y las etiquetas cortas se recortan dentro de su caja", async () => {
    const src = (await import("node:fs")).readFileSync("components/offers/offer-adapt.tsx", "utf8")
    expect(src).toContain("MAX_CHIP")
    expect(src).toContain('className="max-w-full"')
    expect(src).toContain('<span className="truncate">{x}</span>')
    expect(src).toContain("break-words")
  })
})
