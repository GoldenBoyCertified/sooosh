import { describe, expect, test } from "vitest"
import { buildSummary, type Outcome } from "../core/summary"

const o = (p: Partial<Outcome> & { label: string }): Outcome => ({ key: p.label, kind: "email", state: "lleno", required: false, ...p })

describe("el resumen", () => {
  test("cuenta lo llenado sobre lo que la extensión puede llenar, sin contar sensibles, consentimientos ni preguntas abiertas", () => {
    const s = buildSummary([
      o({ label: "Email" }),
      o({ label: "Teléfono", kind: "phone", state: "lleno_revisa" }),
      o({ label: "Género", kind: "gender", state: "sensible" }),
      o({ label: "Acepto", kind: "consent", state: "consentimiento" }),
      o({ label: "¿Por qué nosotros?", kind: "other", state: "otro" }),
    ])
    expect(s.headline).toBe("Llené 2 de 2 campos.")
    expect(s.llenos).toBe(2)
  })
  test("dice qué revisar, qué falta (obligatorios), qué llenar a mano y qué espera aceptación", () => {
    const s = buildSummary([
      o({ label: "Teléfono", kind: "phone", state: "lleno_revisa" }),
      o({ label: "País", kind: "country", state: "manual", required: true }),
      o({ label: "Ciudad", kind: "city", state: "no_pude" }),
      o({ label: "Nombre", kind: "first_name", state: "ya_tenia_valor" }),
      o({ label: "Correo", state: "bloqueado" }),
      o({ label: "Privacidad", kind: "consent", state: "consentimiento" }),
      o({ label: "Privacidad 2", kind: "consent", state: "consentimiento" }),
      o({ label: "Salario", kind: "salary", state: "sensible" }),
    ])
    expect(s.lines).toEqual([
      "Revisa lo que llené: Teléfono.",
      "Te faltan (obligatorios): País.",
      "Llénalos tú: Ciudad.",
      "La página ya los tenía y no los cambié: Nombre.",
      "Bloqueados por la página: Correo.",
      "Esperan tu aceptación: 2 casillas. No las marqué.",
      "1 pregunta sensible (género, salario, permiso de trabajo…): no se llenan solas.",
    ])
  })
  test("al pulsar de nuevo sobre un formulario ya lleno, no dice «Llené 0»", () => {
    const s = buildSummary([o({ label: "Email", state: "ya_tenia_valor" }), o({ label: "Nombre", kind: "first_name", state: "ya_tenia_valor" })])
    expect(s.headline).toBe("No cambié nada: la página ya tenía lleno lo que puedo llenar.")
  })
  test("sin campos que llenar lo dice", () => {
    expect(buildSummary([o({ label: "¿Por qué?", kind: "other", state: "otro" })]).headline).toBe("No encontré campos para llenar en esta página.")
    expect(buildSummary([]).headline).toBe("No encontré campos para llenar en esta página.")
  })
  test("una etiqueta larguísima no desborda el resumen", () => {
    const s = buildSummary([o({ label: "x".repeat(300), state: "no_pude" })])
    expect(s.lines[0].length).toBeLessThan(80)
  })
})
