// Segunda pasada del título con Ollama LOCAL, solo para los títulos que las reglas no dejaron limpios (Juan, 28-dic-2026). Se corre en el Mac con Ollama encendido.
//   node scripts/refine-titles-ai.mjs                          → en seco: muestra qué cambiaría
//   node scripts/refine-titles-ai.mjs --apply --backup=ruta.json → escribe (guarda antes título y dedupe_key)
//   node scripts/refine-titles-ai.mjs --restore=ruta.json        → deshace
// Si Ollama no responde se detiene sin tocar nada. El modelo solo elige palabras que ya estaban en el título (guardia `acceptTitle`).
import "./ts-alias.mjs"
import { readFileSync, writeFileSync } from "node:fs"
import postgres from "postgres"

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]))
const apply = process.argv.includes("--apply")
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1]
if (apply && !arg("backup")) throw new Error("Con --apply hace falta --backup=ruta.json")
const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false })

if (arg("restore")) {
  for (const c of JSON.parse(readFileSync(arg("restore"), "utf8"))) await sql`update jobs set title = ${c.title}, dedupe_key = ${c.dedupeKey}, offer = jsonb_set(offer, '{title}', ${sql.json(c.title)}) where id = ${c.id}`
  await sql.end()
  process.exit(0)
}
Object.assign(process.env, env)
const { suspicious, aiTitle } = await import("../lib/enrich/title-ai.ts")
const { dedupeKey } = await import("../lib/sources/normalize.ts")
const rows = (await sql`select id, title, company, country, dedupe_key from jobs where status = 'activa'`).filter((r) => suspicious(r.title))
console.log(`${rows.length} títulos sospechosos`)
const done = []
for (const r of rows) {
  try {
    const t = await aiTitle(r.title)
    if (!t) continue
    done.push({ id: r.id, title: r.title, dedupeKey: r.dedupe_key, next: t, dedupe: dedupeKey(t, r.company ?? undefined, r.country ?? undefined) })
    console.log(" ·", r.title.slice(0, 90), "→", t)
  } catch (e) {
    console.log("Se detiene:", e.message)
    break
  }
}
console.log(`${done.length} cambian`)
if (apply && done.length) {
  writeFileSync(arg("backup"), JSON.stringify(done.map(({ id, title, dedupeKey }) => ({ id, title, dedupeKey }))))
  for (const c of done) await sql`update jobs set title = ${c.next}, dedupe_key = ${c.dedupe}, offer = jsonb_set(offer, '{title}', ${sql.json(c.next)}) where id = ${c.id}`
  console.log("escritas")
}
await sql.end()
