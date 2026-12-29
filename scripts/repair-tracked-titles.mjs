// Vuelve a leer el título de las publicaciones de LinkedIn ya guardadas en «Mis ofertas» con el lector actual (`readPost`), a partir del texto que se guardó. Sirve cuando mejora el lector.
//   node scripts/repair-tracked-titles.mjs          → en seco
//   node scripts/repair-tracked-titles.mjs --apply  → escribe (solo cambia el título cuando el lector nuevo da otro)
import "./ts-alias.mjs"
import { readFileSync } from "node:fs"
import postgres from "postgres"
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]))
const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false })
const { readPost, isLinkedInPost } = await import("../lib/offer/post.ts")
const rows = await sql`select id, title, source_url, text from tracked_offers where text is not null and coalesce(offer->>'titleChecked', '') = ''`
let n = 0
for (const r of rows) {
  if (!isLinkedInPost(r.source_url)) continue
  const p = readPost(r.text)
  if (!p || p.title === r.title || p.title === "Vacante de LinkedIn") continue
  n++
  console.log(" ·", r.title.slice(0, 60), "→", p.title)
  if (process.argv.includes("--apply")) await sql`update tracked_offers set title = ${p.title}, offer = jsonb_set(offer, '{title}', to_jsonb(${p.title}::text)) where id = ${r.id}`
}
console.log(`${n} cambian`)
await sql.end()
