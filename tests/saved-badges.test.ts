import { describe, expect, it } from "vitest"
import { savedBadges, type SavedOffer } from "@/components/jobs/saved-offer"
import { offerCardFor } from "@/lib/jobs/offer-card"

const base = (over: Partial<SavedOffer> = {}): SavedOffer => ({
  origin: "enlace", collectionId: null, note: null, id: "1", title: "Diseñador de Producto", company: "Acme", url: "https://acme.co/jobs/1", status: "vigente", savedAt: new Date().toISOString(), postedAt: new Date().toISOString(),
  text: "", offer: { title: "Diseñador de Producto", company: "Acme", requirements: ["3 años en diseño de producto", "Figma", "Inglés"], responsibilities: ["Diseñar flujos", "Investigar usuarios"], niceToHave: [], tools: ["Figma"] } as never, ...over,
})
const badges = (o: SavedOffer) => savedBadges(o, offerCardFor(o.offer, o.text, o.url)).map((b) => b.key)

describe("marcas de las ofertas guardadas (Atajo, enlace, texto…)", () => {
  it("una oferta guardada con enlace lleva «Agregada por ti»", () => {
    expect(badges(base())).toContain("mine")
  })
  it("una de alertas lleva «De tus alertas» y no «Agregada por ti»", () => {
    const k = badges(base({ origin: "alerta" }))
    expect(k).toContain("alert")
    expect(k).not.toContain("mine")
  })
  it("si el texto trae un correo de postulación, muestra «Aplica vía mail» con ese correo", () => {
    const o = base({ text: "Buscamos diseñador. Postula enviando tu CV a talento@acme.co con el asunto Diseño." })
    const all = savedBadges(o, offerCardFor(o.offer, o.text, o.url))
    const mail = all.find((b) => b.key === "mail")
    expect(mail?.label).toBe("Aplica vía mail")
    expect(mail?.detail).toContain("talento@acme.co")
  })
  it("sin correo no hay marca de correo", () => {
    expect(badges(base({ text: "Postula desde nuestro sitio." }))).not.toContain("mail")
  })
  it("una bolsa de talento guardada lleva su marca y no «Poca información»", () => {
    const k = badges(base({ title: "Backend Talent Community", offer: { title: "x" } as never }))
    expect(k).toContain("talent-pool")
    expect(k).not.toContain("quality")
  })
  it("una oferta guardada casi vacía lleva «Poca información»; una completa, «Completa»", () => {
    const pobre = savedBadges(base({ title: "Programador", company: null, offer: { title: "Programador" } as never, postedAt: null }), { skills: [] }).find((b) => b.key === "quality")
    expect(pobre?.label).toBe("Poca información")
    const rica = base({ text: "x", offer: { title: "Diseñador", company: "Acme", requirements: Array(6).fill("req"), responsibilities: Array(6).fill("tarea"), niceToHave: [], tools: ["Figma", "Sketch"], seniority: "senior" } as never })
    const card = { ...offerCardFor(rica.offer, rica.text, rica.url), description: ["d".repeat(500)], salary: { min: 1, currency: "COP", period: "mes" } as never, locationText: "Bogotá", workMode: "remoto" as const, employmentType: "Tiempo completo", seniority: "senior", skills: ["Figma", "Sketch"] }
    expect(savedBadges(rica, card).find((b) => b.key === "quality")?.label).toBe("Completa")
  })
  it("una oferta cerrada lleva «Cerrada» primero", () => {
    expect(badges(base({ status: "finalizada" }))[0]).toBe("closed")
  })
  it("«Nueva» solo si la oferta dice que se publicó hace menos de 48 horas; sin fecha no se afirma nada", () => {
    expect(badges(base({ postedAt: new Date(Date.now() - 3_600_000).toISOString() }))).toContain("new")
    expect(badges(base({ postedAt: new Date(Date.now() - 5 * 86_400_000).toISOString() }))).not.toContain("new")
    expect(badges(base({ postedAt: null }))).not.toContain("new")
  })
  it("una guardada muy antigua o de empresa que oculta su nombre lleva la marca de oferta fantasma, igual que en el buscador", () => {
    const vieja = badges(base({ postedAt: new Date(Date.now() - 200 * 86_400_000).toISOString(), company: "Empresa Confidencial" }))
    expect(vieja).toContain("ghost")
    expect(badges(base())).not.toContain("ghost")
  })
  it("nunca lanza con una oferta guardada rota", () => {
    expect(() => savedBadges(base({ offer: null as never, text: null as never, title: "x" }), { skills: [] })).not.toThrow()
  })
})
