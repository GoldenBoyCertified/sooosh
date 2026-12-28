import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { CvHub } from "@/components/cv/cv-hub"
import { hubOptions } from "@/lib/cv/hub"

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }))

const file = { name: "Juan_Buitrago_CV_ATS.docx", detail: "DOCX · 14 KB · leído en 1 s", notes: [] }
const noop = () => {}

describe("opciones tras subir el CV", () => {
  it("siempre las tres, en el mismo orden y sin una «recomendada»", () => {
    const o = hubOptions({ validated: false, ats: undefined })
    expect(o.map((x) => x.id)).toEqual(["ats", "validate", "offer"])
    expect(JSON.stringify(o)).not.toMatch(/recomend/i)
  })
  it("cada opción dice si ya se hizo", () => {
    const nada = hubOptions({ validated: false, ats: undefined })
    expect(nada[0].status).toEqual({ text: "Sin optimizar", done: false })
    expect(nada[1].status).toEqual({ text: "Sin validar", done: false })
    expect(nada[2].status).toBeUndefined() // continuar con una oferta no es «algo que se completa»
    const todo = hubOptions({ validated: true, ats: { at: "x", validated: true } })
    expect(todo[0].status).toEqual({ text: "Optimizado", done: true })
    expect(todo[1].status).toEqual({ text: "Validado", done: true })
    expect(hubOptions({ validated: true, ats: { at: "x", validated: false } })[0].status).toEqual({ text: "Con sugerencias", done: false })
  })
  it("sin validar, la opción de la oferta avisa que se puede validar después; validado, no", () => {
    expect(hubOptions({ validated: false, ats: undefined })[2].description).toContain("validar después")
    expect(hubOptions({ validated: true, ats: undefined })[2].description).not.toContain("después")
  })
})

describe("pantalla «¿Qué quieres hacer con tu CV?»", () => {
  it("muestra la tarjeta del CV y las tres opciones como botones", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(html).toContain("¿Qué quieres hacer con tu CV?")
    expect(html).toContain("Juan_Buitrago_CV_ATS.docx")
    for (const t of ["Optimizar para ATS", "Validar mis datos", "Continuar con una oferta"]) expect(html).toContain(t)
    expect(html.match(/<button[^>]*class="[^"]*text-left[^"]*"/g)!).toHaveLength(3)
    expect(html).toContain("Sin optimizar")
    expect(html).toContain("Sin validar")
  })
  it("con todo hecho muestra los sellos de «hecho»", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated ats={{ at: "x", validated: true }} onChangeFile={noop} onChoose={noop} />)
    expect(html).toContain(">Optimizado<")
    expect(html).toContain(">Validado<")
    expect(html).not.toContain("Sin validar")
  })
  it("las etiquetas miden lo mismo completadas o no: mismas clases de tamaño y sin ícono", () => {
    const sizes = (h: string) => [...h.matchAll(/<span data-slot="badge"[^>]*class="([^"]*)"/g)].map((m) => ["h-4.5", "px-1", "py-0.5", "leading-none"].filter((c) => m[1].split(" ").includes(c)).join(" "))
    const vacio = renderToStaticMarkup(<CvHub file={{ ...file, ats: null }} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    const hecho = renderToStaticMarkup(<CvHub file={{ ...file, ats: null }} validated ats={{ at: "x", validated: true }} onChangeFile={noop} onChoose={noop} />)
    expect(sizes(vacio)).toEqual(["h-4.5 px-1 py-0.5 leading-none", "h-4.5 px-1 py-0.5 leading-none"])
    expect(sizes(hecho)).toEqual(sizes(vacio))
    expect(hecho).not.toMatch(/data-slot="badge"[^>]*>(?:<svg)/) // sin ícono dentro de la etiqueta
  })

  it("cada tarjeta lleva una casilla redonda con tick: apagada y deshabilitada si no se completó; marcada y activa si sí; la de la oferta siempre apagada", () => {
    const vacio = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />).match(/<span[^>]*role="checkbox"[^>]*>/g)!
    expect(vacio).toHaveLength(3)
    expect(vacio.every((r) => r.includes('aria-checked="false"') && r.includes('aria-disabled="true"'))).toBe(true)
    const hecho = renderToStaticMarkup(<CvHub file={file} validated ats={{ at: "x", validated: true }} onChangeFile={noop} onChoose={noop} />).match(/<span[^>]*role="checkbox"[^>]*>/g)!
    expect(hecho[0]).toContain('aria-checked="true"')
    expect(hecho[0]).not.toContain("aria-disabled")
    expect(hecho[1]).toContain('aria-checked="true"')
    expect(hecho[2]).toContain('aria-checked="false"')
    expect(hecho[2]).toContain('aria-disabled="true"')
  })

  it("la afinidad ATS es una etiqueta junto a la de estado, en la fila del título de «Optimizar para ATS»; no sobre la tarjeta del CV", () => {
    const con = renderToStaticMarkup(<CvHub file={{ ...file, ats: { percent: 69, labelText: "Mejorable", good: false } }} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(con.match(/>69 %</g)).toHaveLength(1)
    const fila = con.match(/<div class="[^"]*flex-wrap[^"]*gap-x-2[^"]*"><div data-slot="item-title"[^>]*>Optimizar para ATS<\/div>.*?<\/div>(?=<p data-slot="item-description")/)![0]
    expect(fila).toContain("Sin optimizar")
    expect(fila).toContain(">69 %<") // solo el número
    expect(fila).not.toContain("Afinidad</")
    expect(fila).toContain('aria-label="Afinidad ATS 69 %"')
    expect(fila).toMatch(/data-slot="badge"[^>]*class="[^"]*border-border[^"]*text-muted-foreground/) // tipo outline
    expect(con.indexOf(">69 %<")).toBeGreaterThan(con.indexOf("Juan_Buitrago_CV_ATS.docx")) // no sobre la tarjeta del CV
    expect(fila.match(/data-slot="badge"/g)).toHaveLength(2)
    expect(renderToStaticMarkup(<CvHub file={{ ...file, ats: undefined }} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)).toContain('aria-label="Midiendo afinidad ATS"')
    expect(renderToStaticMarkup(<CvHub file={{ ...file, ats: null }} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)).not.toContain("afinidad ATS")
  })
  it("título y descripción van juntos (gap-0 y leading-snug) y la descripción llega a 2 líneas como máximo", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(html.match(/data-slot="item-content" class="[^"]*\bgap-0\b/g)).toHaveLength(3)
    const desc = html.match(/data-slot="item-description"[^>]*class="[^"]*"/g)!
    expect(desc).toHaveLength(3)
    expect(desc.every((d) => d.includes("leading-snug") && d.includes("line-clamp-2"))).toBe(true)
  })

  it("el menú no es demasiado ancho ni angosto: la columna se limita a max-w-104 (416 px)", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(html).toContain("max-w-104")
    expect(html).not.toContain("max-w-md")
  })

  it("la tarjeta del CV no lleva borde", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(html).toMatch(/data-slot="attachment"[^>]*class="[^"]*\bborder-0\b/)
  })

  it("la etiqueta de estado va junto al título, separada de él por gap-x-2 (nunca pegada)", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    const rows = html.match(/<div class="[^"]*flex-wrap[^"]*gap-x-2[^"]*"><div data-slot="item-title"[^>]*>[^<]*<\/div>(?:<span data-slot="badge"[^>]*>.*?<\/span>)*<\/div>/g)!
    expect(rows).toHaveLength(3)
    expect(rows[0]).toContain("Sin optimizar")
    expect(rows[1]).toContain("Sin validar")
    expect(rows[2]).not.toContain('data-slot="badge"')
    expect(html).not.toMatch(/data-slot="item-title"[^>]*class="[^"]*line-clamp-none/) // line-clamp-none vuelve el título «block» y anula su gap
    expect(html.match(/data-slot="item-actions"[^>]*>(?:(?!<\/div>).)*data-slot="badge"/g)).toBeNull()
  })

  it("la casilla es un checkbox totalmente redondo (rounded-full), no un radio", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated ats={{ at: "x", validated: true }} onChangeFile={noop} onChoose={noop} />)
    expect(html).not.toContain('role="radio"')
    const boxes = html.match(/<span[^>]*data-slot="checkbox"[^>]*>/g)!
    expect(boxes).toHaveLength(3)
    expect(boxes.every((b) => /class="[^"]*\brounded-full\b/.test(b))).toBe(true)
    expect(html.match(/data-slot="checkbox-indicator"/g)!.length).toBeGreaterThanOrEqual(2) // el tick de las dos casillas marcadas
  })

  it("la tarjeta del CV cambia con una «x» (no una papelera) y la afinidad lleva un ícono de llama", () => {
    const html = renderToStaticMarkup(<CvHub file={{ ...file, ats: { percent: 69, labelText: "Mejorable", good: false } }} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(html).toMatch(/aria-label="Cambiar CV"[^>]*>\s*<svg[^>]*data-glyph="XIcon"/)
    expect(html).not.toContain("Trash2Icon")
    expect(html).toMatch(/data-glyph="FlameIcon"[^>]*>.*?<\/svg>69 %/)
  })
})
