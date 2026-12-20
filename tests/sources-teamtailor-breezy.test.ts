import { describe, expect, it } from "vitest"
import { mapBreezyJob } from "@/lib/sources/adapters/breezy"
import { mapTeamtailorFeed } from "@/lib/sources/adapters/teamtailor"
import { parseAtsUrl } from "@/lib/sources/companies"

const feed = `<rss><channel><title>Acme</title><item><title>Product Designer</title><description>&lt;p&gt;Diseña &amp;amp; prueba&lt;/p&gt;</description><pubDate>Fri, 18 Dec 2026 09:13:51 +0100</pubDate><link>https://acme.teamtailor.com/jobs/1</link><remoteStatus>hybrid</remoteStatus><guid>g1</guid><tt:locations><tt:location><tt:city>Bogotá</tt:city><tt:country>Colombia</tt:country></tt:location></tt:locations></item></channel></rss>`

describe("Teamtailor y Breezy", () => {
  it("leen el canal de Teamtailor", () => {
    expect(mapTeamtailorFeed(feed, "acme")[0]).toMatchObject({ title: "Product Designer", company: "Acme", countries: ["Colombia"], locationText: "Bogotá, Colombia", workMode: "hibrido", externalId: "g1", description: "Diseña & prueba" })
  })
  it("leen la lista de Breezy", () => {
    expect(mapBreezyJob({ id: "1", name: "Data Analyst", url: "https://acme.breezy.hr/p/1", location: { city: "Medellín", country: { id: "CO", name: "Colombia" } } }, "acme")).toMatchObject({ countries: ["CO"], locationText: "Medellín, Colombia" })
  })
  it("reconocen la dirección de la empresa", () => {
    expect(parseAtsUrl("https://acme.teamtailor.com/jobs/1")).toEqual({ ats: "teamtailor", token: "acme" })
    expect(parseAtsUrl("https://acme.breezy.hr/p/1")).toEqual({ ats: "breezy", token: "acme" })
    expect(parseAtsUrl("https://www.teamtailor.com")).toBeNull()
  })
})
