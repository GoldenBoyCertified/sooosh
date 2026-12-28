// Suma al directorio de lectura los tableros hallados por el sondeo (hits.json), salvo los indicados en --skip=a,b. La lectura diaria ya filtra por región y sector.
import "../ts-alias.mjs"
import { readFileSync } from "node:fs"
const { getDb } = await import("../../lib/db/index.ts")
const { addCompany } = await import("../../lib/sources/companies.ts")
const skip = new Set((process.argv.find((a) => a.startsWith("--skip="))?.slice(7) ?? "").split(","))
const db = getDb()
for (const h of JSON.parse(readFileSync(process.argv[2], "utf8"))) {
  if (skip.has(h.token)) { console.log("omitida", h.token); continue }
  const r = await addCompany(db, { ats: h.ats, token: h.token, name: h.name ?? h.company ?? h.token, note: "hallada por sondeo de nombres (28-dic-2026)" })
  console.log("ok", h.ats, h.token, r.id)
}
process.exit(0)
