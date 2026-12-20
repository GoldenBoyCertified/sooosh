import { describe, expect, it } from "vitest"
import { boardUrl } from "@/lib/sources/directory"
import { ATS_LIST, parseAtsUrl } from "@/lib/sources/companies"

describe("tablero de cada empresa", () => {
  it("la dirección armada se reconoce como la misma empresa", () => {
    for (const ats of ATS_LIST) {
      const url = boardUrl(ats, "acme")
      if (url) expect(parseAtsUrl(url), ats).toEqual({ ats, token: "acme" })
    }
  })
  it("sin dirección posible no inventa una", () => {
    expect(boardUrl("workday", "acme/x")).toBeNull()
    expect(boardUrl("workable", "237337")).toBeNull()
  })
})
