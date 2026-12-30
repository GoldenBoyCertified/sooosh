import { describe, expect, it } from "vitest"
import { adminEmails, isAdminEmail } from "@/lib/auth/admin-emails"

describe("correos de administrador", () => {
  it("lee la lista sin importar mayúsculas ni espacios y descarta lo que no es correo", () => {
    expect(adminEmails(" A@x.com , b@y.com,,basura ")).toEqual(["a@x.com", "b@y.com"])
  })
  it("sin configurar, nadie es administrador", () => {
    expect(isAdminEmail("a@x.com", "")).toBe(false)
    expect(isAdminEmail("", "a@x.com")).toBe(false)
    expect(isAdminEmail(null, "a@x.com")).toBe(false)
  })
  it("solo el correo exacto entra", () => {
    expect(isAdminEmail("A@X.com", "a@x.com")).toBe(true)
    expect(isAdminEmail("a@x.com.evil.com", "a@x.com")).toBe(false)
    expect(isAdminEmail("xa@x.com", "a@x.com")).toBe(false)
  })
})
