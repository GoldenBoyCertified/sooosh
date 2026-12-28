// Importa del listado público «remote-es/remotes» (empresas españolas que contratan en remoto con contrato español) SOLO los hechos: nombre de la empresa y la página donde publica sus ofertas.
// Si esa página es de un sistema que sabemos leer (Greenhouse, Lever, Ashby…) la empresa entra al directorio de lectura; si no, queda en el directorio con su enlace.
// node --env-file=.env.local scripts/discovery/import-remotes-es.mjs <README.md> [--dry]
import "./../ts-alias.mjs"
import { readFileSync } from "node:fs"
import postgres from "postgres"
const { parseAtsUrl } = await import("../../lib/sources/companies.ts")

const DRY = process.argv.includes("--dry")
const text = readFileSync(process.argv[2], "utf8")
const rows = []
for (const line of text.split("\n")) {
  const open = line.match(/\[Open positions\]\((https?:\/\/[^)]+)\)/i)?.[1]
  const head = line.replace(/^\*\s+/, "").split(/\[Open positions\]/i)[0]
  const name = (head.match(/^\[([^\]]+)\]\(/)?.[1] ?? head.replace(/\(.*$/, "")).trim()
  if (name && open) rows.push({ name: name.trim(), open })
}
console.log("empresas en la lista:", rows.length)
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const have = new Set((await sql`select ats||':'||lower(token) k from source_companies`).map((r) => r.k))
const names = new Set((await sql`select lower(name) n from company_candidates`).map((r) => r.n))
let boards = 0, dir = 0, skipped = 0
for (const r of rows) {
  const b = parseAtsUrl(r.open)
  if (b) {
    if (have.has(`${b.ats}:${b.token.toLowerCase()}`)) { skipped++; continue }
    boards++; if (!DRY) await sql`insert into source_companies (ats, token, name, note) values (${b.ats}, ${b.token}, ${r.name}, 'lista pública remote-es/remotes (España)') on conflict do nothing`
  } else {
    if (names.has(r.name.toLowerCase())) { skipped++; continue }
    dir++; if (!DRY) await sql`insert into company_candidates (name, country, origin, status, careers_url) values (${r.name}, 'ES', 'remotes-es', 'pagina_hallada', ${r.open}) on conflict do nothing`
  }
}
console.log(`tableros nuevos: ${boards} · al directorio con su enlace: ${dir} · ya estaban: ${skipped}${DRY ? " (prueba, no se escribió)" : ""}`)
await sql.end()
