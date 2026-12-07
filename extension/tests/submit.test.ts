import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { findSubmit, hasCaptcha, submitNow } from "../core/submit"

const docOf = (html: string) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document

describe("encontrar el botón de enviar", () => {
  test("el botón de tipo submit del formulario", () => {
    const d = docOf(`<form><input name="a"><button type="submit">Enviar</button></form>`)
    expect(findSubmit(d)).toMatchObject({ label: "Enviar", final: true })
  })
  test("sin type=submit, por el texto (español, inglés y portugués)", () => {
    for (const t of ["Submit application", "Apply now", "Postular", "Enviar solicitud", "Candidatar-se", "Submeter"]) {
      expect(findSubmit(docOf(`<div><button>${t}</button></div>`))?.final, t).toBe(true)
    }
  })
  test("con varios, gana el último (el envío va al final del formulario)", () => {
    const d = docOf(`<button>Apply now</button><button>Cancelar</button><button type="submit">Enviar</button>`)
    expect(findSubmit(d)?.label).toBe("Enviar")
  })
  test("«Continuar» es un paso intermedio, no el envío", () => {
    const c = findSubmit(docOf(`<button>Continuar</button>`))
    expect(c).toMatchObject({ label: "Continuar", final: false })
    expect(findSubmit(docOf(`<button>Continuar</button><button>Enviar</button>`))?.final).toBe(true)
  })
  test("ignora los desactivados y los botones que no envían", () => {
    expect(findSubmit(docOf(`<button disabled>Enviar</button>`))).toBeNull()
    expect(findSubmit(docOf(`<button>Cancelar</button><button>Volver</button><button>Cerrar</button>`))).toBeNull()
  })
  test("un input type=submit usa su value como texto", () => {
    expect(findSubmit(docOf(`<input type="submit" value="Postularme">`))?.label).toBe("Postularme")
  })
})

describe("captcha", () => {
  test("se detecta, solo para avisar (nunca se toca)", () => {
    expect(hasCaptcha(docOf(`<div class="g-recaptcha" data-sitekey="x"></div>`))).toBe(true)
    expect(hasCaptcha(docOf(`<iframe src="https://hcaptcha.com/x"></iframe>`))).toBe(true)
    expect(hasCaptcha(docOf(`<form><input></form>`))).toBe(false)
  })
})

describe("enviar solo con un clic de una persona", () => {
  const press = () => {
    const d = docOf(`<button type="submit">Enviar</button>`)
    let clicks = 0
    const el = d.querySelector("button") as HTMLElement
    el.addEventListener("click", () => clicks++)
    return { c: findSubmit(d)!, clicks: () => clicks }
  }
  test("un clic que NO es de una persona (isTrusted false) no envía", () => {
    const { c, clicks } = press()
    expect(submitNow(c, { isTrusted: false })).toMatchObject({ ok: false })
    expect(clicks()).toBe(0)
  })
  test("un clic de una persona pulsa el botón de la página", () => {
    const { c, clicks } = press()
    expect(submitNow(c, { isTrusted: true })).toEqual({ ok: true })
    expect(clicks()).toBe(1)
  })
  test("un paso intermedio («Continuar») nunca se pulsa como si fuera el envío", () => {
    const d = docOf(`<button>Continuar</button>`)
    expect(submitNow(findSubmit(d)!, { isTrusted: true })).toMatchObject({ ok: false })
  })
})
