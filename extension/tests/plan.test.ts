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

describe("teléfono y selector de prefijo (caso real de Luk)", () => {
  const luk = `
    <label for="pc">Código de país</label><select id="pc"><option>🇦🇷 +54</option><option>🇧🇴 +591</option><option>🇨🇱 +56</option><option>🇨🇴 +57</option><option>🇲🇽 +52</option><option>🇵🇪 +51</option></select>
    <label for="t">Teléfono (opcional)</label><input id="t" type="tel" name="phone">`

  test("se elige el prefijo del teléfono y en el número va solo el número nacional", () => {
    const f = fieldsOf(luk)
    const plan = planFill(f, buildValues(JUAN))
    expect(plan[0]).toMatchObject({ kind: "phone_prefix", value: "🇨🇴 +57" })
    expect(plan[1]).toMatchObject({ kind: "phone", value: "3001234567" })
  })
  test("un prefijo que la página traía por defecto se cambia, pero se avisa («Revisa»)", () => {
    const f = fieldsOf(luk.replace("<option>🇨🇱 +56</option>", "<option selected>🇨🇱 +56</option>"))
    expect(f[0].hasValue).toBe(true)
    const plan = planFill(f, buildValues(JUAN))
    expect(plan[0]).toMatchObject({ state: "revisa", value: "🇨🇴 +57" })
    expect(plan[0].reason).toMatch(/prefijo/)
  })
  test("si el desplegable no trae el prefijo del teléfono, NO se escribe un número que quedaría con otro país", () => {
    const f = fieldsOf(luk.replace("<option>🇨🇴 +57</option>", ""))
    const plan = planFill(f, buildValues(JUAN))
    expect(plan[0].state).toBe("sin_dato")
    expect(plan[1].state).toBe("sin_dato")
    expect(plan[1].reason).toMatch(/prefijo/)
  })
  test("sin selector de prefijo, el teléfono va completo, en formato internacional", () => {
    const f = fieldsOf(`<label for="t">Número de teléfono</label><input id="t" type="tel" name="phone">`)
    expect(planFill(f, buildValues(JUAN))[0]).toMatchObject({ kind: "phone", value: "+573001234567" })
  })
  test("un campo de teléfono que solo trae el prefijo («+57») cuenta como vacío (Bold)", () => {
    const f = fieldsOf(`<label for="t">Número de teléfono</label><input id="t" type="tel" name="phone" value="+57">`)
    expect(f[0].hasValue).toBe(true)
    expect(planFill(f, buildValues(JUAN))[0]).toMatchObject({ state: "seguro", value: "+573001234567" })
  })
  test("pero un teléfono ya escrito sí se respeta", () => {
    const f = fieldsOf(`<label for="t">Número de teléfono</label><input id="t" type="tel" name="phone" value="+57 311 555 0000">`)
    expect(planFill(f, buildValues(JUAN))[0].state).toBe("ya_tenia_valor")
  })
})

describe("enlaces y widgets personalizados", () => {
  test("un mismo enlace no se escribe en dos campos (Lever: «Portfolio URL» y «Other website»)", () => {
    const f = fieldsOf(`<label for="a">Portfolio URL</label><input id="a" name="urls[Portfolio]"><label for="b">Other website</label><input id="b" name="urls[Other]">`)
    const plan = planFill(f, buildValues(cvOf({ fullName: "Ana Cruz", links: [{ label: "Sitio", url: "https://ana.example.com" }] })))
    expect(plan.map((p) => p.state)).toEqual(["seguro", "sin_dato"])
    expect(plan[1].reason).toMatch(/Ya usé/)
  })
  test("un desplegable personalizado (role=combobox) se deja a la persona: escribir ahí no registra la selección", () => {
    const f = fieldsOf(`<label for="p">País</label><input id="p" name="country" role="combobox" aria-expanded="false">`)
    expect(f[0].custom).toBe(true)
    const plan = planFill(f, buildValues(JUAN))
    expect(plan[0].state).toBe("manual")
    expect(plan[0].value).toBeUndefined()
  })
  test("un campo de archivo con aria de widget no se marca como manual (se adjunta igual)", () => {
    const f = fieldsOf(`<label for="r">Resume</label><input id="r" name="resume" type="file" aria-haspopup="dialog">`)
    expect(planFill(f, buildValues(JUAN, { hasCv: true }))[0].state).toBe("seguro")
  })
})
