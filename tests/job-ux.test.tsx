import { readFileSync } from "node:fs"
import { badgeDate } from "@/lib/jobs/facts"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { JobCard } from "@/components/jobs/job-card"
import { applyChannels, applyCta, applyHint, applyLabel, channelHref, detectApply, isFormUrl } from "@/lib/jobs/apply"
import { buildDraft } from "@/lib/jobs/draft"
import { ago, buildFacts, yearsLabel } from "@/lib/jobs/facts"
import { detectSalary, formatSalary, parseAmount } from "@/lib/jobs/salary"
import type { JobCard as Job } from "@/lib/jobs/search"
import { jobDraftSchema } from "@/lib/jobs/store"
import { jobPostingFromJsonLd } from "@/lib/offer/html"
import { offerSchema } from "@/lib/schemas/offer"

describe("cómo se postula", () => {
  it("por el sitio de la oferta: portal, formulario de la empresa o sitio propio", () => {
    expect(detectApply({ sourceUrl: "https://www.linkedin.com/jobs/view/3912345678/" })).toEqual({ method: "plataforma", platform: "LinkedIn", url: "https://www.linkedin.com/jobs/view/3912345678/" })
    expect(detectApply({ sourceUrl: "https://co.computrabajo.com/ofertas-de-trabajo/x" }).platform).toBe("Computrabajo")
    expect(detectApply({ sourceUrl: "https://boards.greenhouse.io/acme/jobs/1" }).method).toBe("formulario")
    expect(detectApply({ sourceUrl: "https://jobs.lever.co/acme/abc" }).method).toBe("formulario")
    expect(detectApply({ sourceUrl: "https://careers.acme.com/jobs/1" }).method).toBe("sitio")
  })
  it("el enlace de postulación que entrega la fuente manda sobre el enlace de la oferta", () => {
    const a = detectApply({ sourceUrl: "https://www.linkedin.com/jobs/view/3912345678/", applyUrl: "https://jobs.lever.co/acme/abc/apply" })
    expect(a.method).toBe("formulario")
    expect(a.url).toBe("https://jobs.lever.co/acme/abc/apply")
  })
  it("correo: solo con un verbo de postulación cerca es la vía principal; uno suelto queda como alternativa", () => {
    const a = detectApply({ sourceUrl: "texto:abc", text: "Interesados enviar hoja de vida al correo talento@acme.com antes del viernes." })
    expect(a).toEqual({ method: "correo", email: "talento@acme.com", url: "mailto:talento@acme.com", emails: ["talento@acme.com"] })
    expect(detectApply({ sourceUrl: "texto:abc", text: "Para dudas del proceso: rrhh@acme.com" }).method).toBe("desconocido")
    expect(detectApply({ sourceUrl: "texto:abc", text: "Para dudas del proceso: rrhh@acme.com" }).emails).toEqual(["rrhh@acme.com"])
  })
  it("un correo de postulación gana sobre un sitio de empresa genérico, pero no sobre un portal", () => {
    expect(detectApply({ sourceUrl: "https://careers.acme.com/1", text: "Envía tu CV a talento@acme.com" }).method).toBe("correo")
    expect(detectApply({ sourceUrl: "https://www.linkedin.com/jobs/view/3912345678/", text: "Envía tu CV a talento@acme.com" }).method).toBe("plataforma")
  })
  it("correo con «email» o «correo» como pista, aunque antes haya un enlace con puntos", () => {
    const a = detectApply({ sourceUrl: "texto:abc", text: "Apply at https://jobs.acme.example/backend or email talent@acme.example" })
    expect(a.email).toBe("talent@acme.example")
    expect(a.alt?.some((c) => c.method === "correo" && c.email === "talent@acme.example") || a.method === "correo").toBe(true)
  })
  it("sin información no adivina", () => {
    expect(detectApply({ sourceUrl: "texto:abc", text: "Buscamos diseñador." })).toEqual({ method: "desconocido" })
  })
  it("frases para la tarjeta, el botón y la ayuda", () => {
    expect(applyLabel({ method: "plataforma", platform: "LinkedIn" })).toBe("Se aplica en LinkedIn")
    expect(applyLabel({ method: "formulario" })).toBe("Formulario de la empresa")
    expect(applyLabel({ method: "correo", email: "a@b.co" })).toBe("Se aplica por correo")
    expect(applyLabel(null)).toBe("Ver la oferta original")
    expect(applyCta({ method: "plataforma", platform: "Indeed" })).toBe("Postular en Indeed")
    expect(applyHint({ method: "correo", email: "a@b.co" })).toContain("a@b.co")
    expect(applyHint({ method: "plataforma", platform: "LinkedIn" })).toContain("iniciar sesión")
  })
})

describe("varias vías de postulación por oferta", () => {
  const post = "Estamos seleccionando diseñadora UX/UI. Envía tu CV a talento@acme.com o postúlate aquí: https://docs.google.com/forms/d/e/1FAIpQLSesC1qUkXrOmDoZw56L3UqaycGhdyLm5GuFOFVjmMZADEuNNQ/viewform."
  it("correo + Google Form en el texto: la principal es el correo y el formulario queda como alternativa (sin el punto final)", () => {
    const a = detectApply({ sourceUrl: "texto:abc", text: post })
    expect(a.method).toBe("correo")
    expect(a.email).toBe("talento@acme.com")
    expect(a.alt).toEqual([{ method: "formulario", url: "https://docs.google.com/forms/d/e/1FAIpQLSesC1qUkXrOmDoZw56L3UqaycGhdyLm5GuFOFVjmMZADEuNNQ/viewform" }])
    expect(applyChannels(a).map((c) => c.method)).toEqual(["correo", "formulario"])
  })
  it("desde un portal: la principal sigue siendo el portal y se suman correo y formulario", () => {
    const a = detectApply({ sourceUrl: "https://www.linkedin.com/posts/x", text: post })
    expect(a.method).toBe("plataforma")
    expect(applyChannels(a).map((c) => c.method)).toEqual(["plataforma", "correo", "formulario"])
  })
  it("solo un formulario en el texto: es la vía principal; sin otras pistas no hay alternativas", () => {
    expect(detectApply({ sourceUrl: "texto:abc", text: "Postula en https://forms.gle/abc123" })).toEqual({ method: "formulario", url: "https://forms.gle/abc123" })
    expect(detectApply({ sourceUrl: "https://careers.acme.com/1" })).toEqual({ method: "sitio", url: "https://careers.acme.com/1" })
  })
  it("no repite la misma vía ni cuenta un enlace que no es formulario", () => {
    const a = detectApply({ sourceUrl: "texto:abc", text: "Postula en https://forms.gle/abc123", applyUrl: "https://forms.gle/abc123" })
    expect(a.alt).toBeUndefined()
    expect(detectApply({ sourceUrl: "texto:abc", text: "Mira https://acme.com/nosotros" }).method).toBe("desconocido")
  })
  it("reconoce formularios y usa mailto: cuando una vía solo tiene correo", () => {
    expect(isFormUrl("https://docs.google.com/forms/d/e/x/viewform")).toBe(true)
    expect(isFormUrl("https://docs.google.com/document/d/x")).toBe(false)
    expect(channelHref({ method: "correo", email: "a@b.co" })).toBe("mailto:a@b.co")
    expect(applyChannels({ method: "desconocido" })).toEqual([])
    expect(applyChannels({ method: "correo", email: "a@b.co", alt: [{ method: "formulario" }] }).length).toBe(1) // la vía vacía no cuenta
  })
})

describe("salario solo con moneda explícita", () => {
  it("rangos con moneda y palabra de salario", () => {
    expect(detectSalary("Salario: COP 4.000.000 - 6.000.000 mensuales")).toEqual({ min: 4_000_000, max: 6_000_000, currency: "COP", period: "mes" })
    expect(detectSalary("Sueldo: USD 4k – 6k")).toEqual({ min: 4000, max: 6000, currency: "USD", period: "mes" })
    expect(detectSalary("Compensación: 3.500 dólares al año")).toEqual({ min: 3500, currency: "USD", period: "año" })
    expect(detectSalary("Pago: USD 25 por hora")?.period).toBe("hora")
  })
  it("no inventa: sin moneda, sin palabra de salario o sin monto → null", () => {
    expect(detectSalary("Salario competitivo y bonos")).toBeNull()
    expect(detectSalary("Salario: $5.000.000")).toBeNull() // «$» solo: no se sabe la moneda
    expect(detectSalary("Manejarás un presupuesto de USD 10.000 para campañas")).toBeNull()
  })
  it("números con separadores de miles de la región y en inglés", () => {
    expect(parseAmount("4.500.000")).toBe(4_500_000)
    expect(parseAmount("4,500")).toBe(4500)
    expect(parseAmount("4", "millones")).toBe(4_000_000)
    expect(parseAmount("2.5", "k")).toBe(2500)
  })
  it("formato legible", () => {
    expect(formatSalary({ min: 4_000_000, max: 6_000_000, currency: "COP", period: "mes" })).toMatch(/^COP 4\.000\.000 – 6\.000\.000 al mes$/)
    expect(formatSalary({ min: 3000, currency: "USD", period: "año" })).toMatch(/^USD 3\.000 al año$/)
  })
})

const offer = (extra: object = {}) => offerSchema.parse({ title: "Product Designer", company: "Acme", language: "es", requirements: ["Figma"], ...extra })
const job = (over: Partial<Job> = {}): Job => ({
  id: "11111111-1111-4111-8111-111111111111", title: "Product Designer", company: "Acme", locationText: "Bogotá, Colombia", country: "CO", regions: ["CO", "LATAM"], workMode: null, remoteScope: null,
  isNew: false, origin: "feed", employmentType: null, seniority: null, language: "es", skills: [], apply: null, salary: null, roleFamily: null, isTech: true, sourceName: "linkedin", sourceUrl: "https://www.linkedin.com/jobs/view/1/", postedAt: null, createdAt: "2026-11-19T00:00:00Z", offer: offer(), ...over,
})

describe("datos que sí tenemos", () => {
  it("solo aparecen los datos que existen", () => {
    expect(buildFacts(job())).toEqual([])
    const f = buildFacts(job({ workMode: "hibrido", salary: { min: 4_000_000, max: 6_000_000, currency: "COP", period: "mes" }, offer: offer({ yearsExperience: { min: 5 } }) }))
    expect(f.map((x) => [x.key, x.value])).toEqual([["exp", "5+ años"], ["salario", "COP 4.000.000 – 6.000.000 al mes"], ["modalidad", "Híbrido"]])
  })
  it("experiencia en sus variantes y fecha relativa solo con la fecha de la fuente", () => {
    expect(yearsLabel({ min: 3, max: 5 })).toBe("3–5 años")
    expect(yearsLabel({ min: 0 })).toBe("Sin experiencia")
    expect(yearsLabel({ max: 2 })).toBe("Hasta 2 años")
    expect(yearsLabel({})).toBeNull()
    const now = new Date("2026-11-19T12:00:00Z")
    expect(ago("2026-11-19T08:00:00Z", now)).toBe("hoy")
    expect(ago("2026-11-16T00:00:00Z", now)).toBe("hace 3 días")
    expect(ago("2026-09-01T00:00:00Z", now)).toBe("hace 2 meses")
    expect(ago(null, now)).toBeNull()
  })
})

describe("tarjeta de oferta", () => {
  it("con pocos datos: empresa, título y lugar; sin etiquetas vacías ni datos del detalle", () => {
    const html = renderToStaticMarkup(<JobCard job={job({ apply: { method: "plataforma", platform: "LinkedIn" } })} />)
    for (const t of ["Product Designer", "Acme", "Bogotá, Colombia", 'href="/ofertas/11111111-1111-4111-8111-111111111111"']) expect(html).toContain(t)
    for (const t of ["Se aplica en LinkedIn", "No indica", "encaje"]) expect(html).not.toContain(t)
  })
  it("con más datos: UN dato (el salario antes que la experiencia), la modalidad, el encaje abajo y «Nueva» en el recuadro de la izquierda", () => {
    const html = renderToStaticMarkup(
      <JobCard job={{ ...job({ workMode: "remoto", skills: ["Figma"], isNew: true, salary: { min: 3000, currency: "USD", period: "mes" }, offer: offer({ yearsExperience: { min: 4 } }) }), fit: { score: 78, match: true, covered: 3, missing: [] } }} />,
    )
    for (const t of ["USD 3.000 al mes", "Remoto", "78 %", 'data-glyph="FlameIcon"']) expect(html).toContain(t)
    expect(html).toContain("Figma")
    expect(html).not.toContain("4+ años")
  })
})

describe("borrador con camino de postulación y salario", () => {
  const o = offer()
  it("LinkedIn → «Se aplica en LinkedIn»; el salario sale del texto cuando trae moneda", () => {
    const d = buildDraft({ offer: o, text: "Product Designer\nSalario: COP 5.000.000 - 7.000.000 mensuales", url: "https://co.linkedin.com/jobs/view/t-3912345678?trk=x", fallbackHash: "h" })
    expect(d.apply).toMatchObject({ method: "plataforma", platform: "LinkedIn" })
    expect(d.salary).toEqual({ min: 5_000_000, max: 7_000_000, currency: "COP", period: "mes" })
    expect(jobDraftSchema.safeParse(d).success).toBe(true)
  })
  it("el JSON-LD (baseSalary) manda sobre el texto", () => {
    const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Dev", description: "<p>x</p>", baseSalary: { "@type": "MonetaryAmount", currency: "usd", value: { minValue: 3000, maxValue: 4000, unitText: "MONTH" } } })}</script>`
    const ld = jobPostingFromJsonLd(html)!.ld
    expect(ld.salary).toEqual({ min: 3000, max: 4000, currency: "USD", period: "mes" })
    expect(buildDraft({ offer: o, text: "Salario: COP 1.000.000", ld, fallbackHash: "h" }).salary).toMatchObject({ currency: "USD", min: 3000 })
  })
  it("sin enlace ni correo: «Ver la oferta original»; sin monto: no hay salario", () => {
    const d = buildDraft({ offer: o, text: "Buscamos diseñador. Salario competitivo.", fallbackHash: "h" })
    expect(d.apply.method).toBe("desconocido")
    expect(d.salary).toBeUndefined()
  })
})

describe("insignia «Nueva»", () => {
  const rank = (isNew: boolean) => ({ ...job({ isNew }), fit: null }) as unknown as Parameters<typeof JobCard>[0]["job"]
  it("la tarjeta la muestra solo si la oferta entró hace menos de 48 h (isNew)", () => {
    expect(renderToStaticMarkup(<JobCard job={rank(true)} />)).toContain("Nueva")
    expect(renderToStaticMarkup(<JobCard job={rank(false)} />)).not.toContain("Nueva")
  })
})

describe("ofertas seleccionadas por Sooosh", () => {
  it("las fechas se muestran en hora de Colombia y sin puntos: publicada y agregada", async () => {
    const { curatedDates, dayLabel } = await import("@/lib/jobs/facts")
    expect(dayLabel("2026-10-29T19:17:30.572Z")).toBe("29 oct 2026")
    expect(dayLabel("2026-11-21T03:00:00Z")).toBe("20 nov 2026") // 03:00 UTC = 22:00 del día anterior en Bogotá
    expect(dayLabel(null)).toBeNull()
    expect(dayLabel("no es fecha")).toBeNull()
    expect(curatedDates({ postedAt: "2026-10-29T19:17:30.572Z", createdAt: "2026-11-21T15:00:00Z" })).toBe("Publicada el 29 oct 2026 · Agregada el 21 nov 2026")
    expect(curatedDates({ postedAt: null, createdAt: "2026-11-21T15:00:00Z" })).toBe("Agregada el 21 nov 2026")
  })
  it("la tarjeta muestra «Curated by Sooosh» solo si la cargó una persona desde el panel", () => {
    const manual = renderToStaticMarkup(<JobCard job={job({ origin: "manual" })} />)
    const feed = renderToStaticMarkup(<JobCard job={job({ origin: "feed" })} />)
    expect(manual).toContain("Curated by Sooosh")
    expect(feed).not.toContain("Curated by Sooosh")
  })
})

describe("tarjeta de oferta · huecos y reemplazos (anatomía C)", () => {
  const card = (over: Parameters<typeof job>[0], extra: object = {}) => renderToStaticMarkup(<JobCard job={{ ...job(over), ...extra } as never} />)
  it("las marcas son insignias con nombre, todas juntas ABAJO del título (la más importante primero)", () => {
    const both = card({ isNew: true }, { ghost: { level: "probable", signals: [] } })
    expect(both).toContain("Probable oferta fantasma")
    expect(both).toContain("Nueva")
    expect(both.indexOf("Probable oferta fantasma")).toBeLessThan(both.indexOf("Nueva"))
    expect(both.indexOf("<h3")).toBeLessThan(both.indexOf("Nueva"))
    expect(card({})).not.toContain("Nueva")
  })
  it("la fecha es una insignia con formato «02 Oct, 2026» (Hoy y Ayer, si es reciente)", () => {
    expect(badgeDate("2026-10-02T12:00:00", new Date("2026-12-28T12:00:00"))).toBe("02 Oct, 2026")
    expect(badgeDate("2026-12-28T08:00:00", new Date("2026-12-28T12:00:00"))).toBe("Hoy")
    expect(badgeDate("2026-12-27T08:00:00", new Date("2026-12-28T12:00:00"))).toBe("Ayer")
    expect(badgeDate(null)).toBeNull()
  })
  it("no escribe relleno cuando faltan datos (sin salario, sin lugar)", () => {
    const html = card({})
    for (const t of ["Sin salario", "Sin país", "N/D"]) expect(html).not.toContain(t)
  })
  it("todo a la izquierda: título hasta 2 líneas, insignias y etiquetas en una misma fila que pasa a otra línea si no caben", () => {
    const html = card({ workMode: "remoto" })
    for (const c of ["line-clamp-2", "flex-wrap", "Remoto"]) expect(html).toContain(c)
    expect(html).not.toContain("justify-between")
  })
})

describe("tarjeta plana del móvil (Juan, 28-dic-2026)", () => {
  it("sin fondo ni relleno en móvil: solo una línea divisora tenue; el fondo de tarjeta vuelve en escritorio (xl)", () => {
    const t = readFileSync("components/tile.tsx", "utf8")
    expect(t).toContain("border-b border-foreground/5")
    expect(t).toContain("xl:bg-muted")
    expect(t).not.toMatch(/(?<!xl:)\bbg-muted p-3/)
    expect(t).toContain("text-xl leading-snug font-semibold")
  })
  it("la fecha sale siempre, también con la marca «Nueva»", () => {
    expect(readFileSync("components/tile.tsx", "utf8")).not.toContain('key === "new"')
  })
})
