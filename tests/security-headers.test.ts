import { describe, expect, it } from "vitest"
import config from "@/next.config"

describe("cabeceras de seguridad", () => {
  it("impiden enmarcar la app sin romper la entrada con Google ni la ubicación del registro", async () => {
    const [{ headers }] = await config.headers!()
    const get = (k: string) => headers.find((h) => h.key === k)?.value ?? ""
    expect(get("X-Frame-Options")).toBe("SAMEORIGIN")
    expect(get("X-Content-Type-Options")).toBe("nosniff")
    expect(get("Content-Security-Policy")).toContain("frame-ancestors 'self'")
    expect(get("Content-Security-Policy")).not.toContain("form-action")
    expect(get("Permissions-Policy")).toContain("geolocation=(self)")
  })
})
