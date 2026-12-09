import { readFileSync } from "node:fs"
import path from "node:path"
import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { collectFields } from "../core/fields"
import { formatAmount, parseSalaryQuestion, resolveSalary, sanitizeSalary, type SalaryExpectation } from "../core/salary"

const FIX = path.join(__dirname, "fixtures")
type Expected = { fixture: string; etiqueta: string; forma: string; moneda: string | null; periodo: string | null; base: string | null }
const expected = JSON.parse(readFileSync(path.join(FIX, "salary-expected.json"), "utf8")).preguntas as Expected[]

describe("preguntas de salario de formularios reales (anotadas a mano ANTES de ejecutar el detector)", () => {
  for (const e of expected) {
    test(`${e.fixture}: «${e.etiqueta.slice(0, 50)}»`, () => {
      const doc = parseHTML(readFileSync(path.join(FIX, `${e.fixture}.html`), "utf8")).document
      const fields = collectFields(doc).filter((f) => f.label.includes(e.etiqueta))
      expect(fields).toHaveLength(1)
      const q = parseSalaryQuestion(fields[0].label, fields[0].context, fields[0].placeholder)
      expect({ forma: q.shape, moneda: q.currency ?? null, periodo: q.period ?? null, base: q.basis ?? null }).toEqual({ forma: e.forma, moneda: e.moneda, periodo: e.periodo, base: e.base })
    })
  }
})

const MONTHLY_NET_COP: SalaryExpectation = { amount: 8_000_000, min: 7_000_000, max: 9_000_000, currency: "COP", period: "monthly", basis: "net" }

describe("qué se escribe", () => {
  test("una cifra: sin conversiones; lo que el formulario no dice se llena «Revisa»", () => {
    const r = resolveSalary({ shape: "amount" }, MONTHLY_NET_COP)
    expect(r).toMatchObject({ ok: true, value: "8000000", confirmed: false })
    expect(r.ok && r.note).toContain("COP mensual neto")
  })
  test("solo es «Seguro» cuando moneda, periodo y base están confirmados y coinciden", () => {
    expect(resolveSalary({ shape: "amount", currency: "COP", period: "monthly", basis: "net" }, MONTHLY_NET_COP)).toMatchObject({ ok: true, confirmed: true })
  })
  test("si la moneda, el periodo o la base no coinciden NO se llena y se dice por qué (nada se convierte)", () => {
    expect(resolveSalary({ shape: "amount", currency: "USD" }, MONTHLY_NET_COP)).toMatchObject({ ok: false, reason: expect.stringContaining("USD") })
    expect(resolveSalary({ shape: "amount", period: "yearly" }, MONTHLY_NET_COP)).toMatchObject({ ok: false, reason: expect.stringContaining("anual") })
    expect(resolveSalary({ shape: "amount", basis: "gross" }, MONTHLY_NET_COP)).toMatchObject({ ok: false, reason: expect.stringContaining("bruto") })
    expect(resolveSalary({ shape: "amount", currencies: ["MXN", "EUR"] }, MONTHLY_NET_COP)).toMatchObject({ ok: false })
    expect(resolveSalary({ shape: "amount", currencies: ["MXN", "COP"] }, MONTHLY_NET_COP)).toMatchObject({ ok: true }) // «MXN o COP»: la suya está entre las pedidas
  })
  test("mínimo, máximo y rango en un solo campo", () => {
    expect(resolveSalary({ shape: "min" }, MONTHLY_NET_COP)).toMatchObject({ ok: true, value: "7000000" })
    expect(resolveSalary({ shape: "max" }, MONTHLY_NET_COP)).toMatchObject({ ok: true, value: "9000000" })
    expect(resolveSalary({ shape: "range" }, MONTHLY_NET_COP)).toMatchObject({ ok: true, value: "7000000 - 9000000" })
  })
  test("nunca inventa: si falta la cifra pedida, no se llena", () => {
    const onlyRange: SalaryExpectation = { min: 5, max: 8, currency: "COP", period: "monthly", basis: "net" }
    expect(resolveSalary({ shape: "amount" }, onlyRange)).toMatchObject({ ok: false, reason: expect.stringContaining("rango") })
    const onlyAmount: SalaryExpectation = { amount: 5, currency: "COP", period: "monthly", basis: "net" }
    expect(resolveSalary({ shape: "range" }, onlyAmount)).toMatchObject({ ok: false })
    expect(resolveSalary({ shape: "min" }, onlyAmount)).toMatchObject({ ok: false })
  })
  test("pedir varias cifras por separado no se llena solo; pedir la moneda devuelve la de la persona para confirmar", () => {
    expect(resolveSalary({ shape: "unsupported" }, MONTHLY_NET_COP)).toMatchObject({ ok: false })
    expect(resolveSalary({ shape: "currency" }, MONTHLY_NET_COP)).toMatchObject({ ok: true, value: "COP", confirmed: false })
  })
  test("separadores de miles solo si el ejemplo del campo los muestra", () => {
    expect(formatAmount(8_000_000)).toBe("8000000")
    expect(formatAmount(8_000_000, "ej. 1.000.000")).toBe("8.000.000")
    expect(formatAmount(8_000_000, "1,000,000")).toBe("8,000,000")
    expect(formatAmount(950, "1.000.000")).toBe("950")
  })
})

describe("lectura de la pregunta", () => {
  test("la advertencia «no reveles tu salario actual» no convierte la pregunta en otra cosa", () => {
    expect(parseSalaryQuestion("What is your expected base pay? Please do not disclose current or past compensation.").shape).toBe("amount")
  })
  test("mínimo, máximo y rango por la etiqueta", () => {
    expect(parseSalaryQuestion("Salario mínimo esperado").shape).toBe("min")
    expect(parseSalaryQuestion("Expectativa salarial máxima").shape).toBe("max")
    expect(parseSalaryQuestion("Rango salarial esperado").shape).toBe("range")
    expect(parseSalaryQuestion("Desde (salario)").shape).toBe("min")
    expect(parseSalaryQuestion("Hasta (salario)").shape).toBe("max")
  })
  test("moneda por código o símbolo, periodo y base en español, inglés y portugués", () => {
    expect(parseSalaryQuestion("Expected annual gross salary (USD)")).toMatchObject({ currency: "USD", period: "yearly", basis: "gross" })
    expect(parseSalaryQuestion("Pretensão salarial mensal líquida em R$")).toMatchObject({ currency: "BRL", period: "monthly", basis: "net" })
    expect(parseSalaryQuestion("Salario", "COP")).toMatchObject({ currency: "COP" })
  })
  test("por hora no se llena solo", () => {
    expect(parseSalaryQuestion("Expected hourly rate (USD)").shape).toBe("unsupported")
  })
})

describe("la expectativa que llega de la app", () => {
  test("se sanea: moneda de tres letras, periodo y base válidos, cifras positivas y mínimo ≤ máximo", () => {
    expect(sanitizeSalary({ amount: 8000000.4, currency: "cop", period: "monthly", basis: "net" })).toEqual({ amount: 8000000, currency: "COP", period: "monthly", basis: "net" })
    expect(sanitizeSalary({ min: 9, max: 5, currency: "COP", period: "monthly", basis: "net" })).toBeNull()
    expect(sanitizeSalary({ amount: -1, currency: "COP", period: "monthly", basis: "net" })).toBeNull()
    expect(sanitizeSalary({ amount: 1, currency: "PESOS", period: "monthly", basis: "net" })).toBeNull()
    expect(sanitizeSalary({ amount: 1, currency: "COP", period: "weekly", basis: "net" })).toBeNull()
    expect(sanitizeSalary({ amount: 1, currency: "COP", period: "yearly" })).toBeNull()
    expect(sanitizeSalary(null)).toBeNull()
    expect(sanitizeSalary({ amount: 1e15, currency: "COP", period: "yearly", basis: "gross" })).toBeNull()
  })
})
