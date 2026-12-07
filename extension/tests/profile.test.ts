import { describe, expect, test } from "vitest"
import type { CV } from "../../lib/schemas/cv"
import { buildValues, findCountry, matchCountryOption, normalizePhone, parseLocation, splitName, splitPhone } from "../core/profile"

const cvOf = (header: Record<string, unknown>, experience: Record<string, unknown>[] = []) =>
  ({ header: { taglines: [], links: [], ...header }, experience, education: [], skills: [] }) as unknown as CV

describe("nombre y apellido", () => {
  test("con dos palabras es claro", () => {
    expect(splitName("Juan Buitrago")).toEqual({ first: "Juan", last: "Buitrago", derived: false })
  })
  test("una partícula se pega a la palabra que sigue", () => {
    expect(splitName("Ana de la Cruz")).toEqual({ first: "Ana", last: "de la Cruz", derived: false })
  })
  test("con tres o más palabras es ambiguo: queda marcado como deducido", () => {
    expect(splitName("Juan Carlos Buitrago").derived).toBe(true)
    expect(splitName("María José Pérez Gómez")).toEqual({ first: "María José", last: "Pérez Gómez", derived: true })
  })
  test("una sola palabra: solo nombre, sin apellido inventado", () => {
    expect(splitName("Cher")).toEqual({ first: "Cher", last: "", derived: false })
    expect(splitName("")).toEqual({ first: "", last: "", derived: false })
  })
})

describe("teléfono: solo en formato internacional", () => {
  test("con prefijo se acepta tal cual, sin espacios", () => {
    expect(normalizePhone("+57 300 123 4567")).toEqual({ value: "+573001234567" })
    expect(normalizePhone("0044 20 7946 0958")).toEqual({ value: "+442079460958" })
  })
  test("sin prefijo y sin país NO se adivina (en Bold, 3001234567 pasó a ser +30, Grecia)", () => {
    const r = normalizePhone("3001234567")
    expect(r.value).toBeUndefined()
    expect(r.note).toMatch(/prefijo/)
  })
  test("sin prefijo pero con el país del perfil, y con la forma de ese país, se deduce y se marca", () => {
    expect(normalizePhone("3001234567", "colombia")).toMatchObject({ value: "+573001234567", derived: true })
    expect(normalizePhone("5512345678", "mexico")).toMatchObject({ value: "+525512345678", derived: true })
  })
  test("con el país del perfil pero con otra forma, no se deduce", () => {
    expect(normalizePhone("12345", "colombia").value).toBeUndefined()
    expect(normalizePhone("3001234567", "argentina").value).toBeUndefined()
  })
  test("un número imposible de largo se rechaza", () => {
    expect(normalizePhone("+12").value).toBeUndefined()
    expect(normalizePhone("").value).toBeUndefined()
  })
})

describe("ubicación y países", () => {
  test("«ciudad, país» se separa", () => {
    expect(parseLocation("Bogotá, Colombia")).toMatchObject({ city: "Bogotá", country: { key: "colombia" } })
    expect(parseLocation("Madrid, España").country?.key).toBe("espana")
    expect(parseLocation("Medellín")).toEqual({ city: "Medellín" })
    expect(parseLocation("Colombia")).toMatchObject({ country: { key: "colombia" } })
    expect(parseLocation("Colombia")).not.toHaveProperty("city")
  })
  test("los países se reconocen en español, inglés y portugués", () => {
    expect(findCountry("Brasil")?.key).toBe("brasil")
    expect(findCountry("Brazil")?.key).toBe("brasil")
    expect(findCountry("Spain")?.key).toBe("espana")
    expect(findCountry("Estados Unidos")?.key).toBe("estados unidos")
    expect(findCountry("Narnia")).toBeUndefined()
  })
  test("se elige la opción del desplegable aunque traiga prefijo, bandera o esté en otro idioma", () => {
    const col = findCountry("Colombia")!
    expect(matchCountryOption(["Argentina +54", "Colombia +57", "Chile +56"], col)).toBe("Colombia +57")
    expect(matchCountryOption(["🇨🇴 Colombia"], col)).toBe("🇨🇴 Colombia")
    expect(matchCountryOption(["Isle of Man", "Spain"], findCountry("España")!)).toBe("Spain")
    expect(matchCountryOption(["Argentina", "Chile"], col)).toBeUndefined()
  })
})

describe("buildValues: del CV a los valores", () => {
  const cv = cvOf(
    {
      fullName: "Ana de la Cruz",
      email: "ana@example.com",
      phone: "+57 300 123 4567",
      location: "Bogotá, Colombia",
      links: [
        { label: "LinkedIn", url: "linkedin.com/in/ana-cruz" },
        { label: "GitHub", url: "https://github.com/anacruz" },
        { label: "X", url: "https://x.com/anacruz" },
        { label: "Portafolio", url: "https://ana.design" },
        { label: "Blog", url: "https://blog.ana.design" },
      ],
    },
    [{ company: "Bold", role: "Product Designer", startDate: "2022", endDate: "Actual" }],
  )
  const v = buildValues(cv, { hasCv: true })

  test("datos directos", () => {
    expect(v.full_name?.value).toBe("Ana de la Cruz")
    expect(v.email?.value).toBe("ana@example.com")
    expect(v.phone).toEqual({ value: "+573001234567", derived: undefined, note: undefined })
    expect(v.resume_file?.value).toBe("cv.pdf")
  })
  test("los enlaces se clasifican por su dirección y se les agrega https://", () => {
    expect(v.linkedin).toMatchObject({ value: "https://linkedin.com/in/ana-cruz", handle: "ana-cruz" })
    expect(v.github).toMatchObject({ value: "https://github.com/anacruz", handle: "anacruz" })
    expect(v.twitter).toMatchObject({ handle: "anacruz" })
    expect(v.website?.value).toBe("https://ana.design") // el primero que no es red conocida
  })
  test("ciudad y país salen de la ubicación y quedan marcados como deducidos", () => {
    expect(v.city).toMatchObject({ value: "Bogotá", derived: true })
    expect(v.country).toMatchObject({ value: "Colombia", derived: true })
  })
  test("el empleo actual no es deducido; uno terminado sí", () => {
    expect(v.current_company).toMatchObject({ value: "Bold", derived: false })
    const old = buildValues(cvOf({ fullName: "Ana Cruz" }, [{ company: "Acme", role: "Dev", startDate: "2019", endDate: "2021" }]))
    expect(old.current_company).toMatchObject({ value: "Acme", derived: true })
  })
  test("un teléfono sin prefijo y sin país reconocible no genera valor y dice por qué", () => {
    const x = buildValues(cvOf({ fullName: "Ana Cruz", phone: "3001234567", location: "Narnia" }))
    expect(x.phone).toBeUndefined()
    expect(x.problems?.phone).toMatch(/prefijo/)
  })
  test("sin CV conectado no hay archivo; lo que falta no se inventa", () => {
    const x = buildValues(cvOf({ fullName: "Ana Cruz" }))
    expect(x.resume_file).toBeUndefined()
    expect(x.email).toBeUndefined()
    expect(x.linkedin).toBeUndefined()
  })
})

describe("splitPhone", () => {
  test("separa el prefijo conocido más largo del número nacional", () => {
    expect(splitPhone("+573001234567")).toEqual({ cc: "57", national: "3001234567" })
    expect(splitPhone("+593 99 123 4567")).toEqual({ cc: "593", national: "991234567" })
    expect(splitPhone("+1 415 555 0100")).toEqual({ cc: "1", national: "4155550100" })
  })
  test("sin «+» o con un prefijo desconocido no se parte (no se adivina)", () => {
    expect(splitPhone("3001234567")).toBeUndefined()
    expect(splitPhone("+999123456789")).toBeUndefined()
    expect(splitPhone("+57")).toBeUndefined()
  })
})
