import { describe, expect, it } from "vitest"
import { IMPORT_MAX, linksFromArchive } from "@/lib/linkedin/archive"

describe("importar el archivo de datos de LinkedIn", () => {
  it("saca ofertas y publicaciones de un .csv sin depender de los nombres de las columnas", () => {
    const csv = [
      'Date Saved,Job Url,Job Title,Company Name',
      '"12/20/26, 10:00 AM","https://www.linkedin.com/jobs/view/4502540431/?trackingId=x","Product Designer","Acme"',
      '12/19/26,https://www.linkedin.com/comm/jobs/view/product-designer-at-acme-4502540432,UX,Beta',
      'https://www.linkedin.com/feed/update/urn:li:activity:7540784626227217618/',
      'https://linkedin.com/posts/persona-ejemplo_uxui-share-7540784626227217618-Uhup',
      "https://evil.com/jobs/view/4502540433",
      "https://www.linkedin.com/in/alguien/",
    ].join("\n")
    expect(linksFromArchive(csv)).toEqual([
      "https://www.linkedin.com/jobs/view/4502540431/",
      "https://www.linkedin.com/jobs/view/4502540432/",
      "https://www.linkedin.com/feed/update/urn:li:activity:7540784626227217618/",
    ])
  })
  it("pone tope y no se rompe con texto vacío", () => {
    expect(linksFromArchive("")).toEqual([])
    const many = Array.from({ length: IMPORT_MAX + 50 }, (_, i) => `https://www.linkedin.com/jobs/view/${4500000000 + i}/`).join("\n")
    expect(linksFromArchive(many)).toHaveLength(IMPORT_MAX)
  })
})
