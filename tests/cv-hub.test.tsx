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
    expect(todo[0].status).toEqual({ text: "Optimizado para ATS", done: true })
    expect(todo[1].status).toEqual({ text: "Validado", done: true })
    expect(hubOptions({ validated: true, ats: { at: "x", validated: false } })[0].status).toEqual({ text: "Con sugerencias para ATS", done: false })
  })
  it("sin validar, la opción de la oferta avisa que se puede validar después; validado, no", () => {
    expect(hubOptions({ validated: false, ats: undefined })[2].description).toContain("validar tus datos después")
    expect(hubOptions({ validated: true, ats: undefined })[2].description).not.toContain("después")
  })
})

describe("pantalla «¿Qué quieres hacer con tu CV?»", () => {
  it("muestra la tarjeta del CV y las tres opciones como botones, sin badges de estado", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(html).toContain("¿Qué quieres hacer con tu CV?")
    expect(html).toContain("Juan_Buitrago_CV_ATS.docx")
    for (const t of ["Optimizar para ATS", "Validar mis datos", "Continuar con una oferta"]) expect(html).toContain(t)
    expect(html.match(/<button[^>]*class="[^"]*text-left[^"]*"/g)!).toHaveLength(3)
    expect(html).not.toContain('data-slot="badge"')
  })
  it("sin nada hecho: tres radios apagados y deshabilitados", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    const radios = html.match(/<span[^>]*role="radio"[^>]*>/g)!
    expect(radios).toHaveLength(3)
    expect(radios.every((r) => r.includes('aria-checked="false"') && r.includes('aria-disabled="true"'))).toBe(true)
  })
  it("con ATS y validación hechos: esos dos radios quedan marcados y activos; el de la oferta sigue apagado", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated ats={{ at: "x", validated: true }} onChangeFile={noop} onChoose={noop} />)
    const radios = html.match(/<span[^>]*role="radio"[^>]*>/g)!
    expect(radios[0]).toContain('aria-checked="true"')
    expect(radios[0]).not.toContain("aria-disabled")
    expect(radios[1]).toContain('aria-checked="true"')
    expect(radios[2]).toContain('aria-checked="false"')
    expect(radios[2]).toContain('aria-disabled="true"')
    expect(html).toContain("Optimizar para ATS: Optimizado para ATS")
    expect(html).toContain("Validar mis datos: Validado")
  })
  it("no hay bordes en las opciones ni en el panel, y hay líneas entre las opciones", () => {
    const html = renderToStaticMarkup(<CvHub file={file} validated={false} ats={undefined} onChangeFile={noop} onChoose={noop} />)
    expect(html).not.toMatch(/data-slot="item"[^>]*border-border/)
    expect(html).not.toContain("rounded-2xl border")
    expect(html.match(/data-slot="item-separator"/g)).toHaveLength(2) // entre tres opciones
  })
})
