import { describe, expect, it } from "vitest"
import { pendingPath, sharedLink } from "@/lib/share-link"

describe("compartir una oferta", () => {
  it("saca el enlace de lo que manda el Atajo o el menú de compartir", () => {
    expect(sharedLink({ texto: "https://www.linkedin.com/jobs/view/123/" })).toBe("https://www.linkedin.com/jobs/view/123/")
    expect(sharedLink({ text: "Mira esta vacante: https://lnkd.in/abc." })).toBe("https://lnkd.in/abc")
    expect(sharedLink({ texto: "sin enlace" })).toBeNull()
    expect(sharedLink({ link: "javascript:alert(1)" })).toBeNull()
  })
  it("tras entrar solo vuelve a «guardar» de esta app", () => {
    expect(pendingPath("/guardar?texto=https%3A%2F%2Fx.com")).toBe("/guardar?texto=https%3A%2F%2Fx.com")
    for (const bad of ["https://evil.com", "//evil.com", "/ofertas", "/guardar?a b", undefined]) expect(pendingPath(bad)).toBeNull()
  })
})
