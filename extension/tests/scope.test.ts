import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { collectFields } from "../core/fields"
import { pickRoot } from "../core/scope"

const docOf = (html: string) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document

describe("dónde está el formulario de postulación", () => {
  test("se elige el formulario con más campos, no el buscador ni el boletín", () => {
    const d = docOf(`
      <form id="buscar"><input name="q" placeholder="Buscar"></form>
      <form id="boletin"><input type="email" name="correo"></form>
      <form id="aplicar"><input name="a"><input name="b"><input name="c"><input name="d"></form>`)
    const root = pickRoot(d) as Element
    expect(root.id).toBe("aplicar")
    expect(collectFields(root).length).toBe(4)
  })
  test("sin <form> (Ashby arma el formulario con div) se usa el documento", () => {
    const d = docOf(`<div><input name="a"><input name="b"><input name="c"></div>`)
    expect(pickRoot(d)).toBe(d)
  })
  test("si ningún formulario llega a 3 campos, se usa el documento", () => {
    const d = docOf(`<form><input name="a"><input name="b"></form><div><input name="c"></div>`)
    expect(pickRoot(d)).toBe(d)
  })
})
