import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { findEmbeddedForms } from "../core/frames"

const doc = (html: string, url = "https://empresa.example/carreras/1") => {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`)
  Object.defineProperty(document, "location", { value: new URL(url) })
  return document as unknown as Document
}

describe("formularios dentro de un marco", () => {
  test("reconoce Greenhouse, Lever y Ashby embebidos", () => {
    const d = doc('<iframe src="https://job-boards.greenhouse.io/embed/job_app?for=x&token=1"></iframe><iframe src="https://jobs.lever.co/x/123/apply"></iframe><iframe src="https://jobs.ashbyhq.com/x/1"></iframe>')
    expect(findEmbeddedForms(d).map((f) => f.host)).toEqual(["job-boards.greenhouse.io", "jobs.lever.co", "jobs.ashbyhq.com"])
  })
  test("un marco de otro sitio con pinta de postulación también cuenta; un video o un mapa no", () => {
    const d = doc('<iframe src="https://portal.otra.example/apply/now"></iframe><iframe src="https://www.youtube.com/embed/x"></iframe><iframe src="https://maps.example/embed"></iframe>')
    expect(findEmbeddedForms(d).map((f) => f.host)).toEqual(["portal.otra.example"])
  })
  test("reconoce el formulario de Wompi (Salesforce) embebido en su página de empleo", () => {
    const d = doc('<iframe src="https://cloud.email.wompi.com/trabaja_con_nosotros?vacancy=developer"></iframe>', "https://wompi.com/es/co/vacantes/detalle?vacancy=developer")
    expect(findEmbeddedForms(d).map((f) => f.host)).toEqual(["cloud.email.wompi.com"])
  })
  test("ignora marcos del mismo origen, vacíos, de about:blank, javascript: y repetidos", () => {
    const d = doc('<iframe src="/carreras/form"></iframe><iframe></iframe><iframe src="about:blank"></iframe><iframe src="javascript:alert(1)"></iframe><iframe src="https://jobs.lever.co/a"></iframe><iframe src="https://jobs.lever.co/a"></iframe>')
    expect(findEmbeddedForms(d)).toEqual([{ href: "https://jobs.lever.co/a", host: "jobs.lever.co" }])
  })
  test("un dominio parecido pero distinto no se toma por la plataforma", () => {
    const d = doc('<iframe src="https://evilgreenhouse.io/x"></iframe>')
    expect(findEmbeddedForms(d)).toEqual([])
  })
})
