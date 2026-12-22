import { describe, expect, it } from "vitest"
import { linkedinPostDate } from "@/lib/linkedin/post-date"

const now = new Date("2026-12-22T12:00:00Z")
const at = (url: string) => linkedinPostDate(url, now)?.toISOString() ?? null

describe("fecha de una publicación de LinkedIn desde su enlace", () => {
  it("lee el número de las direcciones con share-, activity- y urn:li:activity:", () => {
    expect(at("https://linkedin.com/posts/persona-ejemplo_uxui-diseno-share-7540784626227217618-Uhup")).toBe("2026-12-21T14:25:55.896Z")
    expect(at("https://www.linkedin.com/posts/otra-persona_buscamos-gente-para-el-equipo-share-7536726790434194642-5nNA")).toBe("2026-12-10T09:41:32.452Z")
    expect(at("https://www.linkedin.com/feed/update/urn:li:activity:7539463654769427666/")).toBe("2026-12-17T22:56:51.758Z")
    expect(at("https://linkedin.com/posts/buscamos-dise%C3%B1adora-uxui-para-empresa-share-7539696164292003026-SB5Z")).toBe("2026-12-18T14:20:46.348Z")
  })
  it("no inventa: sin número, fuera de LinkedIn, número absurdo o dirección rota dan null", () => {
    expect(at("https://linkedin.com/jobs/view/123456")).toBeNull()
    expect(at("https://empresa.com/posts/share-7540784626227217618-x")).toBeNull()
    expect(at("https://linkedin.com/posts/x-share-1000000000000000000-ab")).toBeNull() // 1970 + algo: antes de 2015
    expect(at("https://linkedin.com/posts/x-share-9000000000000000000-ab")).toBeNull() // en el futuro
    expect(at("https://linkedin.com/posts/%E0%A4%A-share-7540784626227217618")).toBeNull()
    expect(linkedinPostDate(null, now)).toBeNull()
  })
})
