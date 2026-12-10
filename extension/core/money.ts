/**
 * Cifras con separadores («6.000.000», «6,000,000.00», «6 000 000»), en los dos sentidos:
 *  - `parseMoney`: lo que la persona escribe en Ajustes → número entero (acepta puntos, comas, espacios, símbolos y decimales).
 *  - `styleOf` y `formatMoney`: cómo ESCRIBE la cifra un formulario, leído de su ejemplo (placeholder): sin separadores, con puntos o comas de miles, con o sin decimales.
 * Funciones puras. Nunca se inventa la forma: sin ejemplo en el campo, se escribe solo con dígitos.
 */
export type NumberStyle = { thousands: string; decimal: string; decimals: number }
export const PLAIN: NumberStyle = { thousands: "", decimal: "", decimals: 0 }

/** El número de un texto con separadores. `.` y `,` pueden ser miles o decimales; el último de los dos, si hay ambos, es el decimal. */
export function parseMoney(text: string): number | undefined {
  const t = text.replace(/[^\d.,]/g, "")
  if (!/\d/.test(t)) return undefined
  const dot = t.lastIndexOf(".")
  const comma = t.lastIndexOf(",")
  let integer = t
  let fraction = ""
  const split = (i: number) => {
    integer = t.slice(0, i).replace(/[.,]/g, "")
    fraction = t.slice(i + 1).replace(/[.,]/g, "")
  }
  if (dot >= 0 && comma >= 0) split(Math.max(dot, comma))
  else {
    const i = Math.max(dot, comma)
    const count = (t.match(/[.,]/g) ?? []).length
    const after = i >= 0 ? t.length - i - 1 : 0
    // Un solo separador seguido de 1 o 2 cifras es un decimal («6000000.50»); con 3 cifras, o repetido, es de miles («6.000.000»).
    if (i >= 0 && count === 1 && (after === 1 || after === 2)) split(i)
    else integer = t.replace(/[.,]/g, "")
  }
  const n = Number(`${integer || "0"}${fraction ? `.${fraction}` : ""}`)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined
}

/** Cómo se muestra una cifra en Ajustes (la convención colombiana: puntos de miles). */
export const formatMoneyInput = (n: number | undefined): string => (n === undefined ? "" : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."))

/** Lee del ejemplo de un campo («6.000,00», «$6,000.00», «6 000 000») cómo escribe las cifras ese formulario. Sin cifra de ejemplo: solo dígitos. */
export function styleOf(example: string): NumberStyle {
  const token = /\d[\d.,'  ]*\d|\d/.exec(example)?.[0]
  if (!token) return PLAIN
  const seps = [...token.matchAll(/[.,'  ]/g)]
  if (seps.length === 0) return PLAIN
  const last = seps[seps.length - 1]
  const after = token.length - (last.index ?? 0) - 1
  const decimal = (last[0] === "." || last[0] === ",") && (after === 1 || after === 2) ? last[0] : ""
  const thousandsSep = seps.find((s) => s[0] !== decimal)
  return { thousands: thousandsSep ? (thousandsSep[0] === " " ? " " : thousandsSep[0]) : "", decimal, decimals: decimal ? after : 0 }
}

/** Escribe `n` con el estilo del formulario. */
export function formatMoney(n: number, style: NumberStyle = PLAIN): string {
  const int = String(Math.round(n))
  const grouped = style.thousands ? int.replace(/\B(?=(\d{3})+(?!\d))/g, style.thousands) : int
  return style.decimals > 0 ? `${grouped}${style.decimal}${"0".repeat(style.decimals)}` : grouped
}
