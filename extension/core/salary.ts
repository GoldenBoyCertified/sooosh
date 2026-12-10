/**
 * Expectativa salarial inteligente (Fase 4b; decisión de Juan del 7-dic-2026). La persona define en Ajustes un valor preferido y/o un rango, con moneda, periodo y bruto o neto.
 * Aquí se lee QUÉ PIDE cada pregunta del formulario (una cifra, un mínimo, un máximo, un rango en un solo campo, la moneda…) y qué dicen de moneda, periodo y bruto/neto,
 * y se decide si se puede llenar. Reglas del plan: nada se inventa ni se CONVIERTE (si el periodo o la moneda no coinciden, no se llena y se dice); lo que no se puede confirmar se llena marcado «Revisa».
 * Funciones puras, sin DOM ni red.
 */
import { norm } from "./dictionary"
import { formatMoney, PLAIN, styleOf } from "./money"

export type SalaryPeriod = "monthly" | "yearly"
export type SalaryBasis = "gross" | "net"
export type SalaryExpectation = { amount?: number; min?: number; max?: number; currency: string; period: SalaryPeriod; basis: SalaryBasis }

export const MAX_SALARY = 1_000_000_000_000
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v > 0 && v <= MAX_SALARY ? Math.round(v) : undefined)

/** Lo que llega de la app o del almacenamiento se reduce a una expectativa válida, o `null` si no hay cifra utilizable. */
export function sanitizeSalary(raw: unknown): SalaryExpectation | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const currency = typeof r.currency === "string" && /^[A-Za-z]{3}$/.test(r.currency.trim()) ? r.currency.trim().toUpperCase() : undefined
  const period = r.period === "monthly" || r.period === "yearly" ? r.period : undefined
  const basis = r.basis === "gross" || r.basis === "net" ? r.basis : undefined
  if (!currency || !period || !basis) return null
  const amount = num(r.amount)
  const min = num(r.min)
  const max = num(r.max)
  if (amount === undefined && min === undefined && max === undefined) return null
  if (min !== undefined && max !== undefined && min > max) return null
  const out: SalaryExpectation = { currency, period, basis }
  if (amount !== undefined) out.amount = amount
  if (min !== undefined) out.min = min
  if (max !== undefined) out.max = max
  return out
}

// ---------------------------------------------------------------- qué pide la pregunta
export type SalaryShape = "amount" | "min" | "max" | "range" | "currency" | "unsupported"
export type SalaryQuestion = {
  shape: SalaryShape
  /** La moneda que el campo o su entorno dicen (código de tres letras). */
  currency?: string
  /** Si nombra varias monedas distintas («MXN or COP»), todas. */
  currencies?: string[]
  period?: SalaryPeriod
  basis?: SalaryBasis
}

const CODES = new Set(["COP", "USD", "EUR", "MXN", "CLP", "ARS", "BRL", "PEN", "UYU", "GBP", "CAD", "AUD", "CHF", "BOB", "PYG", "VES", "CRC", "GTQ", "DOP", "PAB"])
const SYMBOLS: [RegExp, string][] = [
  [/R\$/, "BRL"],
  [/€/, "EUR"],
  [/£/, "GBP"],
]

/** Quita las advertencias del tipo «no reveles tu salario actual»: nombran el salario pero no son la pregunta. */
function withoutDisclaimers(text: string): string {
  return text.replace(/(please\s+)?(do not|don'?t|no)\s+(disclose|share|reveal|include|incluyas|reveles|compartas|menciones)[^.?!]*[.?!]?/gi, " ")
}

function currenciesIn(raw: string): string[] {
  const found = new Set<string>()
  for (const w of raw.match(/\b[A-Z]{3}\b/g) ?? []) if (CODES.has(w)) found.add(w)
  for (const [re, code] of SYMBOLS) if (re.test(raw)) found.add(code)
  return [...found]
}

/** Lee la pregunta de salario: su etiqueta, el entorno del campo (texto pegado al campo y de su ayuda) y el ejemplo escrito (placeholder). */
export function parseSalaryQuestion(label: string, context = "", placeholder = ""): SalaryQuestion {
  const rawLabel = withoutDisclaimers(label)
  const text = norm(`${rawLabel} ${context}`)
  const ask = norm(rawLabel)

  // El campo que SOLO pide la moneda (un desplegable «Currency» junto a la cifra).
  if (/^(currency|moneda|moeda|divisa)\b/.test(ask.replace(/^\W+/, "")) && !/(salary|salario|sueldo|expectativa)/.test(ask)) return { shape: "currency" }

  const currencies = currenciesIn(`${rawLabel} ${context} ${placeholder}`)
  const q: SalaryQuestion = { shape: "amount" }
  if (currencies.length === 1) q.currency = currencies[0]
  if (currencies.length > 1) q.currencies = currencies

  if (/(mensual|mensal|monthly|per month|al mes|por mes|a month|\/mo\b|\bmes\b)/.test(text)) q.period = "monthly"
  else if (/(anual|yearly|annual|per year|al ano|por ano|a year|\/yr\b|\bano\b)/.test(text)) q.period = "yearly"
  if (/(bruto|gross|antes de impuestos|before tax)/.test(text)) q.basis = "gross"
  else if (/(neto|liquid[oa]|net\b|take home|after tax|despues de impuestos)/.test(text)) q.basis = "net"

  // Lo que no se llena solo: varias cifras por separado, o un periodo que no es mensual ni anual.
  if (/(specified separately|por separado|separadamente|separately|\bote\b|on target earnings|variable aparte)/.test(text) || /(hourly|por hora|hora\b|\bhour\b)/.test(text)) return { ...q, shape: "unsupported" }

  const asksRange = /(\brango\b|\brange\b|\bentre\b|\bbetween\b|\bfaixa\b|min.*max|desde.*hasta|from.*to\b)/.test(ask)
  if (asksRange) q.shape = "range"
  else if (/(\bminim[oa]\b|\bminimum\b|\bmin\b|\bdesde\b|\bpiso\b|lower)/.test(ask)) q.shape = "min"
  else if (/(\bmaxim[oa]\b|\bmaximum\b|\bmax\b|\bhasta\b|\bteto\b|upper)/.test(ask)) q.shape = "max"
  return q
}

// ---------------------------------------------------------------- qué escribir
/** Formato del número según el ejemplo del campo: «6.000.000», «6,000,000», «6.000,00», «6 000 000»… Sin ejemplo (o en un campo numérico), solo dígitos. */
export function formatAmount(n: number, example = "", numericField = false): string {
  return formatMoney(n, numericField ? PLAIN : styleOf(example))
}

export type SalaryOutcome =
  | { ok: true; value: string; confirmed: boolean; note?: string }
  | { ok: false; reason: string }

const PERIOD_ES: Record<SalaryPeriod, string> = { monthly: "mensual", yearly: "anual" }
const BASIS_ES: Record<SalaryBasis, string> = { gross: "bruto", net: "neto" }
const summary = (s: SalaryExpectation) => `${s.currency} ${PERIOD_ES[s.period]} ${BASIS_ES[s.basis]}`

/**
 * Decide qué escribir. Nunca convierte ni inventa: una cifra que no está en el perfil no se escribe.
 * Moneda, periodo o base que la pregunta nombra y NO coinciden → no se llena y se dice. Lo que la pregunta no dice → se llena «Revisa» para que la persona confirme.
 */
export function resolveSalary(q: SalaryQuestion, s: SalaryExpectation, example = "", numericField = false): SalaryOutcome {
  if (q.shape === "unsupported") return { ok: false, reason: "Pide varias cifras por separado: escríbelas tú." }
  if (q.shape === "currency") return { ok: true, value: s.currency, confirmed: false, note: "Es la moneda de tu expectativa: confírmala." }

  if (q.currency && q.currency !== s.currency) return { ok: false, reason: `El formulario pide ${q.currency} y tu expectativa es en ${s.currency}: no la lleno.` }
  if (q.currencies && !q.currencies.includes(s.currency)) return { ok: false, reason: `El formulario pide ${q.currencies.join(" o ")} y tu expectativa es en ${s.currency}: no la lleno.` }
  if (q.period && q.period !== s.period) return { ok: false, reason: `Pide un monto ${PERIOD_ES[q.period]} y tu expectativa es ${PERIOD_ES[s.period]}: no la lleno.` }
  if (q.basis && q.basis !== s.basis) return { ok: false, reason: `Pide un monto ${BASIS_ES[q.basis]} y tu expectativa es ${BASIS_ES[s.basis]}: no la lleno.` }

  let value: string | undefined
  if (q.shape === "amount") {
    if (s.amount === undefined) return { ok: false, reason: "Pide una cifra y en Ajustes solo definiste un rango." }
    value = formatAmount(s.amount, example, numericField)
  } else if (q.shape === "min") {
    if (s.min === undefined) return { ok: false, reason: "Pide un mínimo y no lo definiste en Ajustes." }
    value = formatAmount(s.min, example, numericField)
  } else if (q.shape === "max") {
    if (s.max === undefined) return { ok: false, reason: "Pide un máximo y no lo definiste en Ajustes." }
    value = formatAmount(s.max, example, numericField)
  } else {
    if (s.min === undefined || s.max === undefined) return { ok: false, reason: "Pide un rango y en Ajustes no definiste mínimo y máximo." }
    value = `${formatAmount(s.min, example, numericField)} - ${formatAmount(s.max, example, numericField)}`
  }
  const confirmed = q.currency !== undefined && q.period !== undefined && q.basis !== undefined
  return { ok: true, value, confirmed, note: confirmed ? undefined : `No pude confirmar moneda, periodo o si es bruto o neto: tu expectativa es ${summary(s)}.` }
}
