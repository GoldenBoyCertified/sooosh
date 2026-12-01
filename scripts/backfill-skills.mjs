// Corrige las habilidades de las ofertas YA guardadas cuando cambia la taxonomía (las leídas antes no se vuelven a leer solas).
//   node scripts/backfill-skills.mjs            → en seco: cuenta y muestra qué cambiaría, sin escribir nada
//   node scripts/backfill-skills.mjs --apply --backup=ruta.json → escribe (`skills` y `offer.tools` de las ofertas que cambian), guardando ANTES lo que reemplaza
//   node scripts/backfill-skills.mjs --restore=ruta.json        → deshace: devuelve lo guardado en esa copia
// Regla: se quita lo que la taxonomía vieja sumó por una coincidencia anidada (p. ej. «usability testing» → «Pruebas de software») y se agrega lo nuevo que el texto ya dice.
// Nunca se toca lo que la fuente trajo estructurado (no coincide con ningún alias del texto): solo se corrige lo derivado de la taxonomía.
import "./ts-alias.mjs"
import { readFileSync } from "node:fs"
import { writeFileSync } from "node:fs"
import postgres from "postgres"

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]))
const apply = process.argv.includes("--apply")
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1]
if (apply && !arg("backup")) throw new Error("Con --apply hace falta --backup=ruta.json (la copia de lo que se reemplaza).")
const { skillsIn, skillsInRaw } = await import("../lib/analysis/offer-profile.ts")
const sql = postgres(env.DATABASE_URL, { max: 1, prepare: false })

if (arg("restore")) {
  const saved = JSON.parse(readFileSync(arg("restore"), "utf8"))
  for (const c of saved) await sql`update jobs set skills = ${c.skills}, offer = jsonb_set(offer, '{tools}', ${sql.json(c.tools)}) where id = ${c.id}`
  console.log(`restauradas ${saved.length} ofertas`)
  await sql.end()
  process.exit(0)
}

// Solo se AGREGAN las habilidades que la taxonomía v2 incorporó (diseño de producto): lo demás ya estaba y, si no está guardado, fue por el tope de 20 etiquetas al leer la oferta.
const NEW_V2 = new Set(["design-systems", "prototyping", "wireframing", "user-research", "usability-testing", "accessibility", "info-architecture", "interaction-design", "visual-design", "ux-writing", "design-thinking", "journey-mapping", "service-design", "responsive", "product-discovery", "adobe-xd", "figjam", "miro", "framer", "maze", "invision", "zeplin", "storybook", "hotjar", "webflow", "lottie", "after-effects"])
const labels = (list) => list.filter((s) => s.category === "tool" || s.category === "tech").map((s) => s.label)
const rows = await sql`select id, title, skills, offer from jobs where offer is not null`
const changes = []
for (const r of rows) {
  const o = r.offer
  const text = [r.title, ...(o.responsibilities ?? []), ...(o.requirements ?? []), ...(o.niceToHave ?? [])].join("\n")
  const raw = new Set(labels(skillsInRaw(text)))
  const nowSkills = skillsIn(text)
  const now = new Set(labels(nowSkills))
  const fresh = new Set(nowSkills.filter((x) => NEW_V2.has(x.id)).map((x) => x.label))
  const old = r.skills ?? []
  const removed = old.filter((l) => raw.has(l) && !now.has(l))
  const added = [...fresh].filter((l) => !old.includes(l))
  if (removed.length || added.length) changes.push({ id: r.id, title: r.title, old, removed, added, tools: o.tools ?? [] })
}
const count = (k) => changes.reduce((n, c) => n + (c[k].length ? 1 : 0), 0)
console.log(`${rows.length} ofertas revisadas · ${changes.length} cambian (${count("removed")} pierden alguna etiqueta, ${count("added")} ganan alguna)`)
const tally = (k) => Object.entries(changes.flatMap((c) => c[k]).reduce((m, l) => ((m[l] = (m[l] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).slice(0, 12)
console.log("pierden:", JSON.stringify(tally("removed")))
console.log("ganan:", JSON.stringify(tally("added")))
for (const c of changes.slice(0, 5)) console.log(" ·", c.title.slice(0, 50), "| −", c.removed.join(", ") || "—", "| +", c.added.join(", ") || "—")

if (apply) {
  writeFileSync(arg("backup"), JSON.stringify(changes.map((c) => ({ id: c.id, skills: c.old, tools: c.tools }))))
  let n = 0
  for (const c of changes) {
    const skills = [...new Set([...c.old.filter((l) => !c.removed.includes(l)), ...c.added])].slice(0, 20)
    const tools = [...new Set([...c.tools.filter((l) => !c.removed.includes(l)), ...c.added])].slice(0, 12)
    await sql`update jobs set skills = ${skills}, offer = jsonb_set(offer, '{tools}', ${sql.json(tools)}) where id = ${c.id}`
    n++
  }
  console.log(`escritas ${n} ofertas`)
} else console.log("(en seco: nada se escribió; usa --apply para escribir)")
await sql.end()
