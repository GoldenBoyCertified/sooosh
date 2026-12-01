import { describe, expect, it } from "vitest"
import { currencyFromUrl, detectSalary, formatSalary, formatSalaryShort } from "@/lib/jobs/salary"

const indeed = "Especialista UX/UI Senior\nDetalles del empleo\n$1.500.000 - $7.800.000 por mes\nTiempo completo\nDe Bogotá, Cundinamarca"

describe("sueldo con la moneda del sitio (1-dic-2026)", () => {
  it("la moneda sale del país del sitio", () => {
    expect(currencyFromUrl("https://co.indeed.com/viewjob?jk=1")).toBe("COP")
    expect(currencyFromUrl("https://www.computrabajo.com.co/x")).toBe("COP")
    expect(currencyFromUrl("https://mx.indeed.com/x")).toBe("MXN")
    expect(currencyFromUrl("https://www.linkedin.com/jobs/view/1")).toBeUndefined()
    expect(currencyFromUrl(undefined)).toBeUndefined()
  })
  it("«$1.500.000 - $7.800.000 por mes» en un sitio colombiano es un sueldo en COP (queda anotado internamente que la moneda es deducida, sin mostrarlo)", () => {
    const s = detectSalary(indeed, { assume: "COP" })!
    expect(s).toMatchObject({ min: 1_500_000, max: 7_800_000, currency: "COP", period: "mes", assumed: true })
    expect(formatSalary(s)).toBe("COP 1.500.000 – 7.800.000 al mes")
  })
  it("en la caja angosta se ve corto: «COP 1,5–7,8 M/mes»", () => {
    expect(formatSalaryShort({ min: 1_500_000, max: 7_800_000, currency: "COP", period: "mes" })).toBe("COP 1,5–7,8 M/mes")
  })
  it("sin país en el sitio, un «$» suelto sigue sin interpretarse", () => {
    expect(detectSalary(indeed)).toBeNull()
  })
  it("una oferta sin sueldo (Nubank: «No se proporcionó información») no inventa nada", () => {
    expect(detectSalary("Staff Product Designer\nDetalles del empleo\nNo se proporcionó información\nTiempo completo", { assume: "COP" })).toBeNull()
  })
  it("una moneda escrita manda sobre la del sitio y no se marca como deducida", () => {
    const s = detectSalary("Salario: USD 3.000 - 4.000 al mes", { assume: "COP" })!
    expect(s.currency).toBe("USD")
    expect(s.assumed).toBeUndefined()
  })
  it("US$ pegado a letras no se toma como «$»", () => {
    expect(detectSalary("Pagamos US$5.000 por mes", { assume: "COP" })).toBeNull()
  })
})
