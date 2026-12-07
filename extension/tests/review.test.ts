import { describe, expect, test } from "vitest"
import { accepted, cleared, confirmItem, confirmSafe, edited, readiness, sectionsOf, summaryOf, toItems, unaccepted, type ReviewItem } from "../core/review"

const it = (p: Partial<ReviewItem> & { key: string }): ReviewItem => ({ label: p.key, kind: "email", state: "lleno", required: false, confirmed: false, ...p })
const base: ReviewItem[] = [
  it({ key: "email", state: "lleno", value: "a@b.co" }),
  it({ key: "phone", kind: "phone", state: "lleno_revisa", value: "+57…" }),
  it({ key: "nombre", kind: "first_name", state: "lleno_revisa", value: "Ana" }),
  it({ key: "pais", kind: "country", state: "manual", required: true }),
  it({ key: "cv", kind: "resume_file", state: "sin_dato", required: true }),
  it({ key: "ciudad", kind: "city", state: "no_pude" }),
  it({ key: "priv", kind: "consent", state: "consentimiento", required: true }),
  it({ key: "mkt", kind: "consent", state: "consentimiento" }),
  it({ key: "tenia", state: "ya_tenia_valor" }),
  it({ key: "bloq", state: "bloqueado" }),
  it({ key: "sexo", kind: "gender", state: "sensible" }),
]

describe("acciones de la persona", () => {
  test("«Aceptar los seguros» confirma solo lo seguro, no lo que pide revisión", () => {
    const x = confirmSafe(base)
    expect(x.find((i) => i.key === "email")?.confirmed).toBe(true)
    expect(x.find((i) => i.key === "phone")?.confirmed).toBe(false)
  })
  test("«Aceptar» un campo que pide revisión lo confirma; en otro estado no hace nada", () => {
    expect(confirmItem(base, "phone").find((i) => i.key === "phone")?.confirmed).toBe(true)
    expect(confirmItem(base, "cv").find((i) => i.key === "cv")?.confirmed).toBe(false)
  })
  test("«Editar» deja el valor de la persona, confirmado", () => {
    expect(edited(base, "phone", "+57 111").find((i) => i.key === "phone")).toMatchObject({ state: "lleno", value: "+57 111", confirmed: true })
  })
  test("«Vaciar» lo pasa a «te falta», sin valor", () => {
    const i = cleared(base, "email").find((x) => x.key === "email")!
    expect(i).toMatchObject({ state: "sin_dato", confirmed: false })
    expect(i.value).toBeUndefined()
  })
  test("aceptar una casilla y deshacerlo", () => {
    expect(accepted(base, "priv").find((i) => i.key === "priv")?.state).toBe("aceptada")
    expect(unaccepted(accepted(base, "priv"), "priv").find((i) => i.key === "priv")?.state).toBe("consentimiento")
    expect(accepted(base, "email").find((i) => i.key === "email")?.state).toBe("lleno") // solo aplica a casillas
  })
  test("no cambia la lista original", () => {
    confirmSafe(base)
    expect(base.find((i) => i.key === "email")?.confirmed).toBe(false)
  })
})

describe("secciones", () => {
  const s = sectionsOf(base)
  test("lo que pide revisión, lo que falta (obligatorios primero), lo que espera aceptación y lo que no se toca", () => {
    expect(s.revisar.map((i) => i.key)).toEqual(["phone", "nombre"])
    expect(s.llenos.map((i) => i.key)).toEqual(["email"])
    expect(s.faltan.map((i) => i.key)).toEqual(["pais", "cv", "ciudad"])
    expect(s.porAceptar.map((i) => i.key)).toEqual(["priv", "mkt"])
    expect(s.yaTenia.map((i) => i.key)).toEqual(["tenia", "bloq"])
    expect(s.sensibles).toBe(1)
  })
  test("un campo «Revisa» ya confirmado pasa a los llenados", () => {
    const x = sectionsOf(confirmItem(base, "phone"))
    expect(x.revisar.map((i) => i.key)).toEqual(["nombre"])
    expect(x.llenos.map((i) => i.key)).toEqual(["email", "phone"])
  })
})

describe("¿se puede enviar?", () => {
  test("no, mientras falte algo obligatorio o una aceptación obligatoria; y dice qué", () => {
    const r = readiness(base)
    expect(r.ready).toBe(false)
    expect(r.missing).toEqual(["pais", "cv", "priv"])
    expect(r.pendingReview).toBe(2)
  })
  test("sí, cuando lo obligatorio está resuelto (lo opcional no bloquea)", () => {
    const ok: ReviewItem[] = [it({ key: "a", state: "lleno", required: true }), it({ key: "b", state: "aceptada", required: true }), it({ key: "c", kind: "consent", state: "consentimiento" }), it({ key: "d", state: "sin_dato" })]
    expect(readiness(ok)).toMatchObject({ ready: true, missing: [] })
  })
})

describe("resumen y paso de plan a ítems", () => {
  test("las casillas aceptadas salen en el resumen y ya no cuentan como «esperan tu aceptación»", () => {
    const s = summaryOf(accepted(base, "priv"))
    expect(s.lines).toContain("Casillas aceptadas: priv.")
    expect(s.lines).toContain("Esperan tu aceptación: 1 casilla. No las marqué.")
  })
  test("toItems alinea el valor del plan con cada resultado", () => {
    const items = toItems([{ key: "e", label: "Email", kind: "email", state: "seguro", required: false, via: "x", value: "a@b.co" }], [{ key: "e", label: "Email", kind: "email", state: "lleno", required: false }])
    expect(items[0]).toMatchObject({ value: "a@b.co", confirmed: false })
  })
})
