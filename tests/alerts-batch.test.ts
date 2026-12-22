import { describe, expect, it } from "vitest"
import { alertJobUrl, alertPostUrl } from "@/lib/alerts-batch"

describe("alertas de LinkedIn", () => {
  it("deja solo vacantes de LinkedIn, sin rastreo", () => {
    const want = "https://www.linkedin.com/jobs/view/4502540431/"
    expect(alertJobUrl("https://www.linkedin.com/comm/jobs/view/4502540431/?trackingId=abc")).toBe(want)
    expect(alertJobUrl("https://co.linkedin.com/jobs/view/product-designer-at-acme-4502540431")).toBe(want)
    for (const bad of ["https://evil.com/jobs/view/4502540431", "https://www.linkedin.com/feed/", "javascript:1"]) expect(alertJobUrl(bad)).toBeNull()
  })
})

describe("publicaciones de la campana de LinkedIn", () => {
  const want = "https://www.linkedin.com/feed/update/urn:li:activity:7540784626227217618/"
  it("cualquier forma del enlace de una publicación se reduce a una sola", () => {
    expect(alertPostUrl("https://www.linkedin.com/comm/feed/update/urn:li:activity:7540784626227217618?trackingId=x")).toBe(want)
    expect(alertPostUrl("https://linkedin.com/posts/persona-ejemplo_uxui-share-7540784626227217618-Uhup?utm_source=share")).toBe(want)
    expect(alertPostUrl("https://www.linkedin.com/feed/update/urn:li:ugcPost:7540784626227217618/")).toBe(want)
  })
  it("rechaza lo que no es una publicación de LinkedIn", () => {
    for (const bad of ["https://evil.com/feed/update/urn:li:activity:7540784626227217618", "https://www.linkedin.com/feed/", "https://www.linkedin.com/in/alguien/", "https://www.linkedin.com/jobs/view/4502540431/"]) expect(alertPostUrl(bad), bad).toBeNull()
  })
})
