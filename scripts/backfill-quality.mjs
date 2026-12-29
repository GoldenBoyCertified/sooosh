// Limpia las ofertas YA guardadas con las reglas nuevas de extracción (Juan, 28-dic-2026): título solo con el cargo, años de experiencia, nivel y modalidad que el título o el texto ya decían.
//   node scripts/backfill-quality.mjs                          → en seco: cuenta y muestra ejemplos, sin escribir
//   node scripts/backfill-quality.mjs --apply --backup=ruta.json → escribe, guardando ANTES lo que reemplaza
//   node scripts/backfill-quality.mjs --restore=ruta.json        → deshace
import "./ts-alias.mjs"
import { readFileSync, writeFileSync } from "node:fs"
import postgres from "postgres"

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]))
const apply = process.argv.includes("--apply")
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1]
if (apply && !arg("backup")) throw new Error("Con --apply hace falta --backup=ruta.json")
const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false })

if (arg("restore")) {
  const saved = JSON.parse(readFileSync(arg("restore"), "utf8"))
  for (const c of saved) await sql`update jobs set title = ${c.title}, seniority = ${c.seniority}, work_mode = ${c.workMode}, dedupe_key = ${c.dedupeKey}, offer = ${sql.json(c.offer)} where id = ${c.id}`
  console.log(`restauradas ${saved.length}`)
  await sql.end()
  process.exit(0)
}

const { refineTitle, seniorityIn } = await import("../lib/jobs/title.ts")
const { yearsInText } = await import("../lib/sources/sections.ts")
const { dedupeKey } = await import("../lib/sources/normalize.ts")
const rows = await sql`select id, title, company, country, seniority, work_mode, offer from jobs where status = 'activa'`
const changes = []
const stat = { title: 0, years: 0, seniority: 0, workMode: 0 }
for (const r of rows) {
  const o = r.offer ?? {}
  const lines = [...(o.description ?? []), ...(o.requirements ?? []), ...(o.responsibilities ?? []), ...(o.niceToHave ?? [])]
  const refined = refineTitle(r.title)
  const next = { ...o }
  let title = r.title
  if (refined.changed) { title = refined.title; next.title = title; stat.title++ }
  if (!o.yearsExperience) {
    const y = yearsInText(o.requirements ?? [], lines) ?? refined.years
    if (y) { next.yearsExperience = y; stat.years++ }
  }
  let seniority = r.seniority
  if (!seniority || seniority === "no-especificado") {
    const s = seniorityIn(title)
    if (s) { seniority = s; next.seniority = s; stat.seniority++ }
  }
  let workMode = r.work_mode
  if (!workMode && refined.workMode) { workMode = refined.workMode; stat.workMode++ }
  const changed = title !== r.title || next.yearsExperience !== o.yearsExperience || seniority !== r.seniority || workMode !== r.work_mode
  if (changed) changes.push({ id: r.id, before: r, title, seniority, workMode, offer: next, dedupe: dedupeKey(title, r.company ?? undefined, r.country ?? undefined) })
}
console.log(`${rows.length} activas revisadas · ${changes.length} cambian`, JSON.stringify(stat))
for (const c of changes.filter((c) => c.title !== c.before.title).slice(0, 25)) console.log(" ·", c.before.title.slice(0, 80), "→", c.title)

if (apply) {
  writeFileSync(arg("backup"), JSON.stringify(changes.map((c) => { const { offer, ...b } = c.before; return { id: c.id, title: b.title, seniority: b.seniority, workMode: b.work_mode, dedupeKey: null, offer } })))
  // el backup guarda la oferta ORIGINAL completa y el dedupe_key viejo
  const old = await sql`select id, dedupe_key, offer from jobs where id in ${sql(changes.map((c) => c.id))}`
  const byId = Object.fromEntries(old.map((x) => [x.id, x]))
  writeFileSync(arg("backup"), JSON.stringify(changes.map((c) => ({ id: c.id, title: c.before.title, seniority: c.before.seniority, workMode: c.before.work_mode, dedupeKey: byId[c.id].dedupe_key, offer: byId[c.id].offer }))))
  let n = 0
  for (const c of changes) {
    await sql`update jobs set title = ${c.title}, seniority = ${c.seniority ?? null}, work_mode = ${c.workMode ?? null}, dedupe_key = ${c.dedupe}, offer = ${sql.json(c.offer)} where id = ${c.id}`
    n++
  }
  console.log(`escritas ${n}`)
}
await sql.end()
