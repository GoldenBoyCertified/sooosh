import { describe, expect, it } from "vitest"
import { judgeResponse } from "@/lib/tracking/liveness"

const page = (extra: string) => `<html><head><title>Senior Designer at X | LinkedIn</title></head><body><main>${"Descripción del puesto con muchas palabras de relleno. ".repeat(40)}${extra}</main></body></html>`
const url = "https://www.linkedin.com/jobs/view/4465646242/"

describe("LinkedIn: oferta cerrada", () => {
  it("detecta «No longer accepting applications» aunque esté lejos del inicio", () => {
    const html = page("<div>" + "relleno ".repeat(2000) + "</div><span>No longer accepting applications</span>")
    expect(judgeResponse({ status: 200, finalUrl: url, originalUrl: url, html }).state).toBe("dead")
  })
  it("una oferta abierta sigue viva", () => {
    expect(judgeResponse({ status: 200, finalUrl: url, originalUrl: url, html: page("<button class='apply-button'>Apply</button>") }).state).toBe("alive")
  })
  it("el mismo texto en otro sitio no cierra nada por la regla de LinkedIn", () => {
    const other = "https://example.com/jobs/view/1"
    const html = page("<div>" + "relleno ".repeat(2000) + "</div><span>No longer accepting applications</span>")
    expect(judgeResponse({ status: 200, finalUrl: other, originalUrl: other, html }).reason).not.toContain("LinkedIn")
  })
  it("429 y 999 siguen siendo «no se pudo revisar»", () => {
    expect(judgeResponse({ status: 429, finalUrl: url, originalUrl: url, html: "" }).state).toBe("unknown")
    expect(judgeResponse({ status: 999, finalUrl: url, originalUrl: url, html: "" }).state).toBe("unknown")
  })
})
