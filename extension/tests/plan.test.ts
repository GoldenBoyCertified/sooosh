import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import type { CV } from "../../lib/schemas/cv"
import { collectFields } from "../core/fields"
import { planFill, summarize } from "../core/plan"
import { buildValues } from "../core/profile"

const cvOf = (header: Record<string, unknown>, experience: Record<string, unknown>[] = []) =>
  ({ header: { taglines: [], links: [], ...header }, experience, education: [], skills: [] }) as unknown as CV
const fieldsOf = (html: string) => collectFields(parseHTML(`<!doctype html><html><body>${html}</body></html>`).document)
const by = (plan: ReturnType<typeof planFill>, label: string) => plan.find((p) => p.label === label)!

const JUAN = cvOf({
  fullName: "Juan Buitrago",
  email: "juan@example.com",
  phone: "+57 300 123 4567",
  location: "Bogotá, Colombia",
  links: [{ label: "LinkedIn", url: "https://linkedin.com/in/juanb" }, { label: "GitHub", url: "https://github.com/juanb" }],
})

describe("el plan de llenado", () => {
  test("lo que la página ya tiene NO se pisa, y lo bloqueado no se toca (caso real de Luk)", () => {
    const f = fieldsOf(`
      <label for="n">Nombre *</label><input id="n" name="n" value="Juan">
      <label for="a">Apellido *</label><input id="a" name="a" value="Buitrago">
      <label for="e">Correo electrónico *</label><input id="e" name="e" type="email" value="otro@correo.com" disabled>
      <label for="p">País de Residencia</label><select id="p"><option>Selecciona</option><option selected>Chile</option><option>Colombia</option></select>
      <label for="l">LinkedIn URL (opcional)</label><input id="l" name="l">`)
    const plan = planFill(f, buildValues(JUAN))
    expect(by(plan, "Nombre").state).toBe("ya_tenia_valor")
    expect(by(plan, "Apellido").state).toBe("ya_tenia_valor")
    expect(by(plan, "Correo electrónico").state).toBe("bloqueado")
    expect(by(plan, "País de Residencia").state).toBe("ya_tenia_valor") // «Chile» por defecto, aunque Juan es de Colombia: se avisa, no se cambia
    expect(by(plan, "LinkedIn URL").state).toBe("seguro")
    expect(plan.every((p) => p.value === undefined || p.state === "seguro" || p.state === "revisa")).toBe(true)
  })

  test("sensible, consentimiento y «otro» nunca se llenan", () => {
    const f = fieldsOf(`
      <label for="g">Gender</label><input id="g" name="g">
      <label for="s">Expectativa salarial</label><input id="s" name="s" type="number">
      <label><input type="checkbox" name="c" required> Autorizo el tratamiento de mis datos personales</label>
      <label for="w">Why do you want to work here?</label><textarea id="w"></textarea>`)
    const plan = planFill(f, buildValues(JUAN))
    expect(by(plan, "Gender").state).toBe("sensible")
    expect(by(plan, "Expectativa salarial").state).toBe("sensible")
    expect(by(plan, "Autorizo el tratamiento de mis datos personales").state).toBe("consentimiento")
    expect(by(plan, "Why do you want to work here?").state).toBe("otro")
    expect(plan.some((p) => p.value !== undefined)).toBe(false)
  })

  test("un dato deducido se llena pero queda en «Revisa»", () => {
    const f = fieldsOf(`<label for="n">Nombre</label><input id="n" name="n"><label for="a">Apellidos</label><input id="a" name="a">
      <label for="c">Ciudad</label><input id="c" name="c">`)
    const plan = planFill(f, buildValues(cvOf({ fullName: "Juan Carlos Buitrago", location: "Medellín, Colombia" })))
    expect(by(plan, "Nombre")).toMatchObject({ state: "revisa", value: "Juan" })
    expect(by(plan, "Ciudad")).toMatchObject({ state: "revisa", value: "Medellín" })
  })

  test("un dato claro y con señal fuerte queda «Seguro»", () => {
    const f = fieldsOf(`<label for="e">Email</label><input id="e" name="email" type="email" autocomplete="email">`)
    expect(planFill(f, buildValues(JUAN))[0]).toMatchObject({ state: "seguro", value: "juan@example.com" })
  })

  test("teléfono sin prefijo: no se llena y se dice por qué", () => {
    const f = fieldsOf(`<label for="p">Teléfono</label><input id="p" type="tel" name="phone">`)
    const plan = planFill(f, buildValues(cvOf({ fullName: "Ana Cruz", phone: "3001234567", location: "Narnia" })))
    expect(plan[0].state).toBe("sin_dato")
    expect(plan[0].reason).toMatch(/prefijo/)
  })

  test("un campo que pide solo el usuario recibe el usuario, no el enlace", () => {
    const f = fieldsOf(`<label for="g">What is your GitHub username?</label><input id="g" name="g">`)
    expect(planFill(f, buildValues(JUAN))[0]).toMatchObject({ kind: "github", value: "juanb" })
  })

  test("un desplegable de país recibe la opción exacta, o «sin dato» si no está", () => {
    const con = fieldsOf(`<label for="p">País</label><select id="p"><option>Selecciona</option><option>Argentina +54</option><option>Colombia +57</option></select>`)
    expect(planFill(con, buildValues(JUAN))[0]).toMatchObject({ value: "Colombia +57", state: "revisa" })
    const sin = fieldsOf(`<label for="p">País</label><select id="p"><option>Selecciona</option><option>Argentina</option><option>Chile</option></select>`)
    expect(planFill(sin, buildValues(JUAN))[0].state).toBe("sin_dato")
  })

  test("archivos: el CV solo si hay uno conectado; la carta nunca se inventa", () => {
    const f = fieldsOf(`<label for="r">Resume</label><input id="r" name="resume" type="file"><label for="c">Cover letter</label><input id="c" name="cover_letter" type="file">`)
    const con = planFill(f, buildValues(JUAN, { hasCv: true }))
    expect(by(con, "Resume")).toMatchObject({ kind: "resume_file", state: "seguro" })
    expect(by(con, "Cover letter").state).toBe("sin_dato")
    expect(by(planFill(f, buildValues(JUAN)), "Resume").state).toBe("sin_dato")
  })

  test("el resumen cuenta los estados y dice qué obligatorio falta", () => {
    const f = fieldsOf(`
      <label for="e">Email *</label><input id="e" type="email" name="email" required>
      <label for="t">Teléfono *</label><input id="t" type="tel" name="phone" required>
      <label><input type="checkbox" required> Acepto la política de privacidad</label>`)
    const s = summarize(planFill(f, buildValues(cvOf({ fullName: "Ana Cruz", email: "a@b.co", phone: "3001234567", location: "Narnia" }))))
    expect(s).toMatchObject({ seguro: 1, sinDato: 1, porAceptar: 1 })
    expect(s.faltanObligatorios).toEqual(["Teléfono"])
  })
})
