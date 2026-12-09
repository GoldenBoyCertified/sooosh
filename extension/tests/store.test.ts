import { describe, expect, test } from "vitest"
import { buildStored, MAX_CV_BYTES, sanitizeCv, sanitizeValues } from "../core/store"

const pdf = Buffer.from("%PDF-1.4\n%%EOF\n").toString("base64")

describe("sanitizeValues: lo que llega de la app se reduce a lo llenable", () => {
  test("lo sensible y lo desconocido NO se guardan aunque la app los envíe", () => {
    const v = sanitizeValues({
      email: { value: "a@b.co" },
      gender: { value: "no-debe-guardarse" },
      salary: { value: "no-debe-guardarse" },
      national_id: { value: "no-debe-guardarse" },
      consent: { value: "no-debe-guardarse" },
      inventado: { value: "x" },
    })
    expect(Object.keys(v)).toEqual(["email"])
  })
  test("acota tamaños y tipos", () => {
    const v = sanitizeValues({
      first_name: { value: "x".repeat(301) },
      last_name: { value: 42 },
      city: { value: "  Bogotá  ", derived: true, note: "sale de la ubicación", handle: "h".repeat(121) },
      linkedin: { value: "https://linkedin.com/in/a", handle: "a" },
      website: "no es un objeto",
    })
    expect(v.first_name).toBeUndefined()
    expect(v.last_name).toBeUndefined()
    expect(v.city).toEqual({ value: "Bogotá", derived: true, note: "sale de la ubicación" })
    expect(v.linkedin).toEqual({ value: "https://linkedin.com/in/a", handle: "a" })
    expect(v.website).toBeUndefined()
  })
  test("los motivos de lo que falta se conservan acotados", () => {
    const v = sanitizeValues({ problems: { phone: "sin prefijo", gender: "no", city: "x".repeat(300) } })
    expect(v.problems).toEqual({ phone: "sin prefijo" })
  })
  test("una entrada que no es un objeto no rompe nada", () => {
    expect(sanitizeValues(null)).toEqual({})
    expect(sanitizeValues("texto")).toEqual({})
  })
})

describe("sanitizeCv", () => {
  test("acepta un PDF pequeño", () => {
    expect(sanitizeCv({ name: "cv.pdf", mime: "application/pdf", base64: pdf })).toEqual({ name: "cv.pdf", mime: "application/pdf", base64: pdf })
  })
  test("rechaza un tipo de archivo que no es un documento", () => {
    expect(sanitizeCv({ name: "x.exe", mime: "application/x-msdownload", base64: pdf })).toBeUndefined()
  })
  test("rechaza texto que no es base64", () => {
    expect(sanitizeCv({ name: "cv.pdf", mime: "application/pdf", base64: "<script>alert(1)</script>" })).toBeUndefined()
  })
  test("rechaza un archivo por encima del tope", () => {
    const big = "A".repeat(Math.ceil(((MAX_CV_BYTES + 10) * 4) / 3))
    expect(sanitizeCv({ name: "cv.pdf", mime: "application/pdf", base64: big })).toBeUndefined()
  })
  test("rechaza lo incompleto", () => {
    expect(sanitizeCv({ mime: "application/pdf", base64: pdf })).toBeUndefined()
    expect(sanitizeCv(undefined)).toBeUndefined()
  })
})

describe("buildStored", () => {
  test("sin datos utilizables no hay nada que guardar", () => {
    expect(buildStored({ values: { gender: { value: "x" } } })).toBeNull()
    expect(buildStored({})).toBeNull()
  })
  test("con un CV válido, el perfil recuerda que hay archivo", () => {
    const s = buildStored({ values: { email: { value: "a@b.co" } }, cv: { name: "cv.pdf", mime: "application/pdf", base64: pdf } }, new Date("2026-12-07T12:00:00Z"))
    expect(s?.values.resume_file).toEqual({ value: "cv.pdf" })
    expect(s?.cv?.name).toBe("cv.pdf")
    expect(s?.connectedAt).toBe("2026-12-07T12:00:00.000Z")
  })
  test("un CV inválido se ignora pero el perfil se guarda", () => {
    const s = buildStored({ values: { email: { value: "a@b.co" } }, cv: { name: "x", mime: "text/html", base64: "AAAA" } })
    expect(s?.cv).toBeUndefined()
    expect(s?.values.resume_file).toBeUndefined()
  })
})

describe("preferencias", () => {
  test("todo apagado por defecto; solo `true` exacto enciende", async () => {
    const { sanitizePrefs, buildStored } = await import("../core/store")
    expect(sanitizePrefs(undefined)).toEqual({ showSend: false, autoAccept: false })
    expect(sanitizePrefs({ showSend: "true", autoAccept: 1 })).toEqual({ showSend: false, autoAccept: false })
    expect(sanitizePrefs({ showSend: true, autoAccept: true })).toEqual({ showSend: true, autoAccept: true })
    expect(buildStored({ values: { email: { value: "a@b.co" } }, prefs: { showSend: true } })?.prefs).toEqual({ showSend: true, autoAccept: false })
    expect(buildStored({ values: { email: { value: "a@b.co" } } })?.prefs).toEqual({ showSend: false, autoAccept: false })
  })
})

describe("expectativa salarial en el almacenamiento (Fase 4b)", () => {
  const base = { values: { email: { value: "a@b.co" } } }
  test("va aparte del CV y solo si es válida", () => {
    const st = buildStored({ ...base, salary: { amount: 8000000, currency: "cop", period: "monthly", basis: "net" } })
    expect(st?.salary).toEqual({ amount: 8000000, currency: "COP", period: "monthly", basis: "net" })
    expect(st?.values).not.toHaveProperty("salary") // no se mezcla con los valores del CV
  })
  test("sin cifra o con datos inválidos no se guarda nada", () => {
    expect(buildStored({ ...base })?.salary).toBeUndefined()
    expect(buildStored({ ...base, salary: { amount: -5, currency: "COP", period: "monthly", basis: "net" } })?.salary).toBeUndefined()
    expect(buildStored({ ...base, salary: "mucho" })?.salary).toBeUndefined()
  })
})
