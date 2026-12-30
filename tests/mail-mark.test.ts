import { describe, expect, it } from "vitest"
import { mailMark } from "@/components/jobs/tile-marks"
import { emailsOf } from "@/lib/jobs/apply"

describe("marca «Por correo»", () => {
  it("detecta uno o varios correos de postulación, de los detectados o de las vías", () => {
    expect(emailsOf({ method: "correo", email: "rh@acme.co", emails: ["rh@acme.co", "jobs@acme.co"] })).toEqual(["rh@acme.co", "jobs@acme.co"])
    expect(emailsOf({ method: "correo", email: "rh@acme.co" })).toEqual(["rh@acme.co"])
    expect(emailsOf({ method: "formulario", url: "https://boards.greenhouse.io/x/1" })).toEqual([])
    expect(emailsOf(null)).toEqual([])
  })
  it("el detalle dice a qué correo(s)", () => {
    expect(mailMark(["rh@acme.co"]).detail).toContain("rh@acme.co")
    expect(mailMark(["a@x.co", "b@x.co"]).detail).toContain("2 direcciones")
    expect(mailMark(["a@x.co"])).toMatchObject({ key: "mail", label: "Aplica vía mail" })
  })
})
