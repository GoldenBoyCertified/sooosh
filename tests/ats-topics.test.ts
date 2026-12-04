import { describe, expect, it } from "vitest"
import { topicSummary } from "@/lib/ats/verify"

describe("nota por tópico", () => {
  it("100 si todo cumple, parcial por pesos y omite los tópicos sin reglas aplicables", () => {
    const t = topicSummary([
      { id: "ATS-K1", weight: "C", status: "pass" },
      { id: "ATS-K2", weight: "A", status: "fail" },
      { id: "ATS-E7", weight: "M", status: "pass" },
      { id: "ATS-E8", weight: "A", status: "na" },
    ])
    expect(t.find((x) => x.id === "datos")?.percent).toBe(63) // 5 de 8
    expect(t.find((x) => x.id === "formacion")?.percent).toBe(100)
    expect(t.find((x) => x.id === "habilidades")).toBeUndefined()
  })
})
