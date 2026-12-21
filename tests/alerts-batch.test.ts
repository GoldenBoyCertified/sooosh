import { describe, expect, it } from "vitest"
import { alertJobUrl } from "@/lib/alerts-batch"

describe("alertas de LinkedIn", () => {
  it("deja solo vacantes de LinkedIn, sin rastreo", () => {
    const want = "https://www.linkedin.com/jobs/view/4502540431/"
    expect(alertJobUrl("https://www.linkedin.com/comm/jobs/view/4502540431/?trackingId=abc")).toBe(want)
    expect(alertJobUrl("https://co.linkedin.com/jobs/view/product-designer-at-acme-4502540431")).toBe(want)
    for (const bad of ["https://evil.com/jobs/view/4502540431", "https://www.linkedin.com/feed/", "javascript:1"]) expect(alertJobUrl(bad)).toBeNull()
  })
})
