import { describe, expect, test } from "vitest"
import { formatMoney, formatMoneyInput, parseMoney, styleOf } from "../core/money"
import { formatAmount } from "../core/salary"

describe("lo que se escribe en Ajustes", () => {
  test.each([
    ["6000000", 6000000], ["6.000.000", 6000000], ["6,000,000", 6000000], ["6 000 000", 6000000], ["$ 6.000.000", 6000000],
    ["6.000.000,00", 6000000], ["6,000,000.00", 6000000], ["6000000.50", 6000001], ["6.000,5", 6001], ["1.500", 1500], ["8,5", 9],
    ["COP 7.000.000", 7000000],
  ])("«%s» → %d", (text, n) => expect(parseMoney(text)).toBe(n))
  test.each([[""], ["abc"], ["0"], ["."]])("«%s» no es una cifra", (t) => expect(parseMoney(t)).toBeUndefined())
  test("se muestra con puntos de miles", () => {
    expect(formatMoneyInput(6000000)).toBe("6.000.000")
    expect(formatMoneyInput(850)).toBe("850")
    expect(formatMoneyInput(undefined)).toBe("")
  })
})

describe("cómo escribe las cifras un formulario, leído de su ejemplo", () => {
  test.each([
    ["6.000.000", "6.000.000"], ["6,000,000", "6,000,000"], ["6.000.000,00", "6.000.000,00"], ["6,000,000.00", "6,000,000.00"],
    ["$6.000,00", "6.000.000,00"], ["6000000", "6000000"], ["6 000 000", "6 000 000"], ["COP 6.000.000", "6.000.000"], ["6000,00", "6000000,00"],
    ["", "6000000"], ["Ej: 3500", "6000000"], ["1.000", "6.000.000"], ["1,000", "6,000,000"],
  ])("ejemplo «%s» → %s", (example, out) => expect(formatAmount(6000000, example)).toBe(out))
  test("un campo numérico siempre lleva solo dígitos, aunque el ejemplo traiga separadores", () => expect(formatAmount(6000000, "6.000.000,00", true)).toBe("6000000"))
  test("el estilo y el formato se corresponden", () => {
    expect(styleOf("6.000.000,00")).toEqual({ thousands: ".", decimal: ",", decimals: 2 })
    expect(styleOf("6,000.00")).toEqual({ thousands: ",", decimal: ".", decimals: 2 })
    expect(formatMoney(1234567, styleOf("1 234 567"))).toBe("1 234 567")
  })
})
