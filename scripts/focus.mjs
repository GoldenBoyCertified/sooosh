// Limpieza única del 19-dic-2026: la app es solo de tecnología, diseño, datos, desarrollo e IA. Cierra las ofertas activas que no lo son (no las borra: el vencimiento
// diario borra lo cerrado pasados 14 días). No toca lo cargado a mano desde el panel ni «Mis ofertas».
//   node scripts/focus.mjs          → solo cuenta y muestra ejemplos
//   node scripts/focus.mjs --apply  → cierra y corrige la familia de las que se quedan
import "./ts-alias.mjs"
import { mkdirSync, writeFileSync } from "node:fs"
import { and, eq, inArray, ne } from "drizzle-orm"
const { getDb } = await import("../lib/db/index.ts")
const { jobs } = await import("../lib/db/schema.ts")
const { classifyRole, isTechFamily } = await import("../lib/jobs/classify.ts")

const apply = process.argv.includes("--apply")
const db = getDb()
const rows = await db.select({ id: jobs.id, title: jobs.title, skills: jobs.skills, family: jobs.roleFamily, tech: jobs.isTech }).from(jobs).where(and(eq(jobs.status, "activa"), ne(jobs.origin, "manual")))
const close = []
const refile = new Map()
for (const r of rows) {
  const c = classifyRole({ title: r.title, skills: r.skills ?? [] })
  // Sin pista en el título («ninguna») se respeta lo que se decidió al entrar con el área que declaró la fuente, que no se guarda.
  const family = c.basis === "ninguna" ? r.family : c.family
  if (!isTechFamily(family)) close.push(r)
  else if (family !== r.family || !r.tech) refile.set(family, [...(refile.get(family) ?? []), r.id])
}
const sample = (list) => list.filter((_, i) => i % Math.max(1, Math.floor(list.length / 25)) === 0).map((r) => `  ${r.title.slice(0, 70)}`).join("\n")
console.log(`Activas: ${rows.length} · se quedan: ${rows.length - close.length} · se cierran: ${close.length} (de ellas estaban marcadas como tecnología: ${close.filter((r) => r.tech).length}) · cambian de familia: ${[...refile.values()].flat().length}`)
console.log(`Ejemplos que estaban como tecnología y se cierran:\n${sample(close.filter((r) => r.tech))}`)
console.log(`Ejemplos que NO eran tecnología y ahora entran:\n${sample(rows.filter((r) => !r.tech && [...refile.values()].flat().includes(r.id)))}`)
if (apply) {
  const now = new Date().toISOString() // cuenta los 14 días desde hoy, también para los portales
  mkdirSync("data", { recursive: true })
  writeFileSync(`data/focus-cerradas-${now.slice(0, 10)}.json`, JSON.stringify(close.map((r) => r.id)))
  const chunk = (a) => Array.from({ length: Math.ceil(a.length / 500) }, (_, i) => a.slice(i * 500, i * 500 + 500))
  for (const ids of chunk(close.map((r) => r.id))) await db.update(jobs).set({ status: "cerrada", embedding: null, lastSeenAt: now }).where(inArray(jobs.id, ids))
  for (const [family, all] of refile) for (const ids of chunk(all)) await db.update(jobs).set({ roleFamily: family, isTech: true }).where(inArray(jobs.id, ids))
  console.log("Aplicado.")
}
process.exit(0)
