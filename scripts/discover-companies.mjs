// Prueba tableros públicos y guarda cuáles tienen hoy vacantes del sector en Latinoamérica. `--apply` suma al directorio los hallados.
//   node scripts/discover-companies.mjs <carpeta-con-listas> <resultado.jsonl> [ats…]
// Cada lista es `<ats>.txt` (un nombre por línea; `greenhouse2.txt` también es Greenhouse). Se puede interrumpir y repetir: salta lo ya probado.
//   node --env-file=.env.local scripts/discover-companies.mjs --apply <resultado.jsonl> [máximo]
import "./ts-alias.mjs"
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs"
const { externalToDraft } = await import("../lib/sources/normalize.ts")
const { isTechFamily } = await import("../lib/jobs/classify.ts")
const load = async (name, fn) => (await import(`../lib/sources/adapters/${name}.ts`))[fn]
const FETCH = {
  greenhouse: await load("greenhouse", "fetchGreenhouse"),
  lever: await load("lever", "fetchLever"),
  ashby: await load("ashby", "fetchAshby"),
  workable: await load("workable", "fetchWorkable"),
  recruitee: await load("recruitee", "fetchRecruitee"),
  smartrecruiters: await load("smartrecruiters", "fetchSmartRecruiters"),
  bamboohr: await load("bamboohr", "fetchBambooHR"),
  teamtailor: await load("teamtailor", "fetchTeamtailor"),
  breezy: await load("breezy", "fetchBreezy"),
  gem: await load("gem", "fetchGem"),
}
// Publican el mismo aviso repetido en masa (uno por país) o repiten avisos de otras empresas; o son la misma cuenta con otro nombre.
const SKIP = new Set(["lever:bluelightconsulting", "recruitee:rebootmonkey", "lever:jobgether", "recruitee:transperfect", "recruitee:transperfect4"])
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean) : [])

if (process.argv[2] === "--apply") {
  const { getDb } = await import("../lib/db/index.ts")
  const { listCompanies, addCompany } = await import("../lib/sources/companies.ts")
  const db = getDb()
  const have = new Set((await listCompanies(db)).map((c) => `${c.ats}:${c.token.toLowerCase()}`))
  // Vale la lectura si tiene vacantes en Colombia o al menos tres en la región.
  const found = read(process.argv[3]).map((l) => JSON.parse(l)).filter((r) => (r.countries.CO > 0 || r.latam >= 3) && !have.has(`${r.ats}:${r.token.toLowerCase()}`) && !SKIP.has(`${r.ats}:${r.token}`))
  // Primero las de Colombia y luego las de más vacantes en la región.
  found.sort((a, b) => (b.countries.CO ?? 0) - (a.countries.CO ?? 0) || b.latam - a.latam)
  let added = 0
  for (const r of found.slice(0, Number(process.argv[4] ?? found.length))) added += (await addCompany(db, { ats: r.ats, token: r.token, name: r.name, note: "hallada en el índice web" })).created ? 1 : 0
  console.log(`Sumadas ${added} de ${found.length} halladas`)
  process.exit(0)
}

const [dir, out, ...only] = process.argv.slice(2)
const done = new Set(read(out).map((l) => JSON.parse(l)).map((r) => `${r.ats}:${r.token}`))
const lists = {}
for (const f of readdirSync(dir).filter((f) => f.endsWith(".txt") && f !== "log.txt")) {
  const ats = f.replace(/2?\.txt$/, "")
  if (FETCH[ats] && (!only.length || only.includes(ats))) lists[ats] = [...new Set([...(lists[ats] ?? []), ...read(`${dir}/${f}`)])]
}
// Cada plataforma va por su lado, una empresa a la vez y con pausa; si pide esperar varias veces seguidas, se deja.
await Promise.all(
  Object.entries(lists).map(async ([ats, tokens]) => {
    let limited = 0
    let hits = 0
    for (const [i, token] of tokens.entries()) {
      if (done.has(`${ats}:${token}`)) continue
      await new Promise((r) => setTimeout(r, ats === "workable" ? 2500 : 500))
      const row = { ats, token, latam: 0, countries: {} }
      try {
        const { jobs } = await FETCH[ats](token, undefined, { signal: AbortSignal.timeout(20_000) })
        limited = 0
        for (const j of jobs) {
          const d = externalToDraft(j)?.draft
          if (!d || !isTechFamily(d.roleFamily) || d.country === "ES") continue
          row.latam++
          row.countries[d.country ?? "LATAM"] = (row.countries[d.country ?? "LATAM"] ?? 0) + 1
          row.name ??= j.company
        }
        if (row.latam) hits++
      } catch (e) {
        if (/429/.test(e.message)) {
          if (++limited >= 5) return console.log(`${ats}: pidió esperar; se deja en ${i} de ${tokens.length}`)
          await new Promise((r) => setTimeout(r, 30_000 * limited))
          continue
        }
      }
      appendFileSync(out, JSON.stringify(row) + "\n")
    }
    console.log(`${ats}: ${tokens.length} probadas, ${hits} con vacantes del sector en la región`)
  }),
)
process.exit(0)
