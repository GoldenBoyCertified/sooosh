import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { OfferSummary } from "@/components/offers/offer-summary"
import { offerCardFor } from "@/lib/jobs/offer-card"
import { offerSchema } from "@/lib/schemas/offer"

const TEXT = `Especialista UX/UI Senior / Product Designer – Plataformas de Gestión Documental
Socius Colombia SAS
Bogotá, Cundinamarca
Descripción del cargo
Buscamos un Especialista UX/UI Senior con experiencia en investigación, diseño de experiencia de usuario y construcción de interfaces.
Experiencia construyendo wireframes de baja y alta fidelidad.
Experiencia construyendo y manteniendo Design Systems.
Conocimientos de accesibilidad digital y estándares WCAG.
Experiencia utilizando Miro, FigJam o herramientas colaborativas equivalentes.
Tiempo completo
Lugar de trabajo: Híbrido en Bogotá, Cundinamarca`
const OFFER = offerSchema.parse({
  title: "Especialista UX/UI Senior / Product Designer",
  company: "Socius Colombia SAS",
  language: "es",
  seniority: "senior",
  requirements: ["Experiencia construyendo wireframes de baja y alta fidelidad.", "Experiencia construyendo y manteniendo Design Systems."],
  niceToHave: ["Experiencia utilizando Miro, FigJam o herramientas colaborativas equivalentes."],
  responsibilities: ["Analizar las necesidades de los usuarios."],
  tools: ["Miro"],
})
const read = (f: string) => readFileSync(f, "utf8")

describe("la tarjeta de la oferta (mismas reglas del buscador, sin IA)", () => {
  it("saca ubicación, modalidad, contrato, nivel y habilidades del texto de una oferta de otro sitio", () => {
    const c = offerCardFor(OFFER, TEXT)
    expect(c.workMode).toBe("hibrido")
    expect(c.locationText).toContain("Bogotá")
    expect(c.employmentType).toBe("Tiempo completo")
    expect(c.seniority).toBe("senior")
    expect(c.skills).toEqual(expect.arrayContaining(["Design Systems", "Accesibilidad", "Wireframes", "Miro", "FigJam"]))
  })
  it("no inventa el sueldo: un «$» sin moneda explícita no se interpreta (decisión de `lib/jobs/salary.ts`)", () => {
    expect(offerCardFor(OFFER, TEXT + "\n$1.500.000 - $7.800.000 por mes").salary).toBeUndefined()
    expect(offerCardFor(OFFER, TEXT + "\nSueldo: COP 4.000.000 - 6.000.000 por mes").salary).toMatchObject({ currency: "COP", min: 4_000_000, max: 6_000_000 })
  })
})

describe("OfferSummary · la presentación compartida", () => {
  it("con la tarjeta muestra cabecera, datos, habilidades y las tres listas, igual que el detalle del buscador", () => {
    const html = renderToStaticMarkup(<OfferSummary offer={OFFER} card={offerCardFor(OFFER, TEXT)} subtitle="Socius Colombia SAS" />)
    expect(html).toContain("Especialista UX/UI Senior / Product Designer")
    expect(html).toContain("Socius Colombia SAS · Híbrido en Bogotá")
    for (const t of ["Modalidad", "Híbrido", "Contrato", "Tiempo completo", "Nivel", "Habilidades", "Design Systems", "Qué harás", "Qué piden", "Se valora"]) expect(html, t).toContain(t)
    expect(html).toContain("wireframes de baja y alta fidelidad")
  })
  it("sin la tarjeta (oferta que llegó del buscador) muestra lo que dice su estructura y no rompe", () => {
    const html = renderToStaticMarkup(<OfferSummary offer={OFFER} />)
    expect(html).toContain("Qué piden")
    expect(html).not.toContain("Modalidad")
    expect(html).toContain("Miro") // las herramientas de la estructura hacen de habilidades
  })
  it("marca las habilidades que el CV ya muestra", () => {
    const html = renderToStaticMarkup(<OfferSummary offer={OFFER} card={offerCardFor(OFFER, TEXT)} covered={new Set(["design systems"])} />)
    expect(html).toContain("(tu CV lo muestra)")
  })
})

describe("el detalle del buscador y el paso «Oferta» comparten los mismos componentes", () => {
  it("JobDetail usa OfferFacts, OfferSkills y OfferList (sin su propia copia)", () => {
    const s = read("components/jobs/job-detail.tsx")
    expect(s).toContain('from "@/components/offers/offer-summary"')
    expect(s).toContain("<OfferFacts facts={facts} />")
    expect(s).toContain("<OfferSkills skills={job.skills} covered={profileCv ? covered : null} />")
    expect(s).toContain('<OfferList title="Qué piden"')
    expect(s).not.toContain("function List(")
  })
  it("el paso «Oferta» muestra el resumen compartido con la tarjeta que devuelve /api/offer", () => {
    const s = read("components/steps/step-offer.tsx")
    expect(s).toContain("<OfferSummary offer={o} card={value.card}")
    expect(s).toContain("card: r.card")
    expect(s).not.toContain("Ver lo que entendí")
  })
})

describe("POST /api/offer devuelve la tarjeta", () => {
  it("al analizar un texto, la respuesta trae `card` (también la que sale de la caché)", async () => {
    vi.stubEnv("RESULT_CACHE", "off")
    vi.doMock("@/lib/ai/parse-offer", async (orig) => ({ ...(await orig<typeof import("@/lib/ai/parse-offer")>()), parseOfferText: async () => ({ data: OFFER, meta: {}, dropped: [], via: "json" }) }))
    vi.doMock("@/lib/offer/clean", async (orig) => ({ ...(await orig<typeof import("@/lib/offer/clean")>()), cleanOfferText: async (t: string) => ({ text: t, removed: 0, llm: false }) }))
    const { POST } = await import("@/app/api/offer/route")
    const r = await POST(new Request("http://x/api/offer", { method: "POST", body: JSON.stringify({ text: TEXT.repeat(2), cleaned: true }) }))
    const b = await r.json()
    expect(r.status).toBe(200)
    expect(b.offer.title).toBe(OFFER.title)
    expect(b.card).toMatchObject({ workMode: "hibrido", employmentType: "Tiempo completo" })
    expect(b.card.skills).toContain("Design Systems")
    vi.doUnmock("@/lib/ai/parse-offer")
    vi.doUnmock("@/lib/offer/clean")
    vi.unstubAllEnvs()
  })
})
