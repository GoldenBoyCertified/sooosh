/**
 * Pruebas del llenado con linkedom. Simulan los comportamientos medidos en páginas reales en la Fase 0:
 * una página que borra lo escrito (Greenhouse, si se llena antes de que termine de cargar) y una máscara de teléfono que reformatea o cambia el país (Bold).
 */
import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { acceptConsent, applyPlanned, attachFile, digitsOnly, isConsentAccepted, sameValue } from "../core/fill"
import { collectFields, type RawField } from "../core/fields"
import type { PlannedField } from "../core/plan"

const doc = (html: string) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document
const one = (html: string): { field: RawField; el: HTMLInputElement } => {
  const d = doc(html)
  const field = collectFields(d)[0]
  return { field, el: field.controls[0] as HTMLInputElement }
}
const planned = (p: Partial<PlannedField>): PlannedField => ({ key: "k", label: "x", kind: "email", state: "seguro", required: false, via: "test", value: "a@b.co", ...p })

describe("escribir y comprobar", () => {
  test("escribe con el setter nativo y avisa con `input` y `change`", () => {
    const { field, el } = one(`<label for="e">Email</label><input id="e" name="email">`)
    const events: string[] = []
    el.addEventListener("input", () => events.push("input"))
    el.addEventListener("change", () => events.push("change"))
    const r = applyPlanned(field, planned({ value: "ana@example.com" }))
    expect(r.ok).toBe(true)
    expect(el.value).toBe("ana@example.com")
    expect(events).toEqual(["input", "change"])
  })

  test("si la página borra lo escrito, se detecta (Greenhouse llenado demasiado pronto)", () => {
    const { field, el } = one(`<label for="e">Email</label><input id="e" name="email">`)
    el.addEventListener("input", () => setTimeout(() => undefined, 0)) // la página no se enteró
    // Simula el restablecimiento de React: tras el evento, el valor vuelve a quedar vacío.
    el.addEventListener("change", () => {
      Object.defineProperty(el, "value", { configurable: true, get: () => "", set: () => undefined })
    })
    const r = applyPlanned(field, planned({ value: "ana@example.com" }))
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/no quedó/)
  })

  test("una máscara que reformatea el teléfono es aceptable si los dígitos coinciden", () => {
    const { field, el } = one(`<label for="p">Teléfono</label><input id="p" type="tel" name="phone">`)
    el.addEventListener("input", () => {
      const d = digitsOnly(el.value)
      el.value = `+${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`
    })
    const r = applyPlanned(field, planned({ kind: "phone", value: "+573001234567" }))
    expect(r.ok).toBe(true)
    expect(r.actual).toBe("+57 300 1234567")
  })

  test("una máscara que cambia el número (Bold: +57 → +30) se detecta y NO se da por bueno", () => {
    const { field, el } = one(`<label for="p">Teléfono</label><input id="p" type="tel" name="phone">`)
    el.addEventListener("input", () => {
      el.value = "+30 01234567"
    })
    const r = applyPlanned(field, planned({ kind: "phone", value: "+573001234567" }))
    expect(r.ok).toBe(false)
  })

  test("solo se llenan los estados «seguro» y «revisa»", () => {
    const { field } = one(`<label for="e">Email</label><input id="e" name="email">`)
    for (const state of ["sin_dato", "ya_tenia_valor", "bloqueado", "consentimiento", "sensible", "otro"] as const) {
      expect(applyPlanned(field, planned({ state })).ok).toBe(false)
    }
    expect(applyPlanned(field, planned({ state: "revisa", value: "x@y.co" })).ok).toBe(true)
  })
})

describe("desplegables", () => {
  test("elige la opción y la comprueba", () => {
    const d = doc(`<label for="p">País</label><select id="p"><option value="">Selecciona</option><option value="co">Colombia</option><option value="cl">Chile</option></select>`)
    const field = collectFields(d)[0]
    const r = applyPlanned(field, planned({ kind: "country", value: "Colombia" }))
    expect(r.ok).toBe(true)
    expect((field.controls[0] as HTMLSelectElement).value).toBe("co")
  })
  test("si la opción no existe, no inventa otra", () => {
    const d = doc(`<label for="p">País</label><select id="p"><option value="">Selecciona</option><option value="cl">Chile</option></select>`)
    const field = collectFields(d)[0]
    const r = applyPlanned(field, planned({ kind: "country", value: "Colombia" }))
    expect(r.ok).toBe(false)
    expect(r.reason).toMatch(/opción/)
  })
})

describe("archivos", () => {
  test("sin archivo no hay nada que adjuntar", () => {
    const { field } = one(`<label for="r">Resume</label><input id="r" type="file" name="resume">`)
    expect(applyPlanned(field, planned({ kind: "resume_file", value: "cv.pdf" })).ok).toBe(false)
  })
  test("en un entorno sin DataTransfer (no es un navegador) avisa en vez de fingir", () => {
    const { el } = one(`<input type="file" name="resume">`)
    expect(attachFile(el, { name: "cv.pdf" } as unknown as File)).toBe(false)
  })
})

describe("consentimientos: solo cuando la persona los acepta", () => {
  test("una casilla se marca", () => {
    const d = doc(`<label><input type="checkbox" name="c"> Acepto la política de privacidad</label>`)
    const field = collectFields(d)[0]
    expect(acceptConsent(field).ok).toBe(true)
    expect((field.controls[0] as HTMLInputElement).checked).toBe(true)
  })
  test("en un par «Sí consiento / No consiento» se elige el afirmativo", () => {
    const d = doc(`<fieldset><legend>Comunicaciones</legend>
      <label><input type="radio" name="g" value="no"> No - I do not consent</label>
      <label><input type="radio" name="g" value="yes"> Yes - I consent</label></fieldset>`)
    const field = collectFields(d)[0]
    expect(field.group).toBe(true)
    expect(acceptConsent(field).ok).toBe(true)
    const [no, yes] = field.controls as HTMLInputElement[]
    expect(yes.checked).toBe(true)
    expect(Boolean(no.checked)).toBe(false)
  })
  test("detecta si ya está aceptada: una casilla marcada, o el «Sí» de un par", () => {
    const one = collectFields(doc(`<label><input type="checkbox" name="c"> Acepto la política de privacidad</label>`))[0]
    expect(isConsentAccepted(one)).toBe(false)
    ;(one.controls[0] as HTMLInputElement).checked = true
    expect(isConsentAccepted(one)).toBe(true)
    const pair = collectFields(doc(`<fieldset><legend>Comunicaciones</legend><label><input type="radio" name="g" value="no"> No - I do not consent</label><label><input type="radio" name="g" value="yes"> Yes - I consent</label></fieldset>`))[0]
    const [no, yes] = pair.controls as HTMLInputElement[]
    no.checked = true
    expect(isConsentAccepted(pair)).toBe(false) // marcó el «No»: no está aceptada
    no.checked = false
    yes.checked = true
    expect(isConsentAccepted(pair)).toBe(true)
  })
  test("si no hay opción afirmativa clara, no marca nada", () => {
    const d = doc(`<fieldset><legend>Elige</legend><label><input type="radio" name="g"> No consiento</label><label><input type="radio" name="g"> Rechazo</label></fieldset>`)
    const field = collectFields(d)[0]
    expect(acceptConsent(field).ok).toBe(false)
    expect((field.controls as HTMLInputElement[]).some((c) => c.checked)).toBe(false)
  })
})

describe("comparación de lo escrito", () => {
  test("teléfono por dígitos; el resto por texto normalizado", () => {
    expect(sameValue("phone", "+573001234567", "+57 300 1234567")).toBe(true)
    expect(sameValue("phone", "+573001234567", "+30 01234567")).toBe(false)
    expect(sameValue("phone", "", "")).toBe(false)
    expect(sameValue("city", "Bogotá", "bogota")).toBe(true)
    expect(sameValue("email", "a@b.co", "c@d.co")).toBe(false)
  })
})
