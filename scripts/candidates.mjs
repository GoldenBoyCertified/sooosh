// Empresas candidatas (plan de cobertura, 21-dic-2026). Se descubren por nombre/dominio, no adivinando el tablero.
//   node --env-file=.env.local scripts/candidates.mjs seed <archivo.txt> [origen]   (una por línea: «Nombre|PAÍS|dominio.com», país y dominio opcionales)
//   node --env-file=.env.local scripts/candidates.mjs probe [máximo] [--no-promote]
//   node --env-file=.env.local scripts/candidates.mjs report
import "./ts-alias.mjs"
import { readFileSync } from "node:fs"
const { getDb } = await import("../lib/db/index.ts")
const c = await import("../lib/sources/candidates.ts")
const db = getDb()
const [cmd, a, b] = process.argv.slice(2)

if (cmd === "seed") {
  const rows = readFileSync(a, "utf8").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, country, domain] = l.split("|").map((x) => x?.trim() || undefined)
    return { name, country, domain, origin: b ?? "manual" }
  })
  console.log(`Nuevas: ${await c.addCandidates(db, rows)} de ${rows.length}`)
} else if (cmd === "probe") {
  const max = Number(a && !a.startsWith("--") ? a : 50)
  const promote = !process.argv.includes("--no-promote")
  const due = await c.dueCandidates(db, max)
  console.log(`Por revisar: ${due.length}`)
  for (const row of due) {
    await new Promise((r) => setTimeout(r, 1000))
    const p = await c.probeCandidate(row.name, row.domain).catch((e) => ({ status: "descubierta", note: String(e.message ?? e).slice(0, 120) }))
    const status = await c.saveProbe(db, row.id, row.name, p, promote)
    console.log(`${status.padEnd(14)} ${row.name}${p.domain ? ` (${p.domain})` : ""}${p.board ? ` → ${p.board.ats}:${p.board.token} sector ${p.board.sector}` : ""}${p.platform ? ` [${p.platform}]` : ""}`)
  }
} else if (cmd === "report") {
  console.log("Candidatas por estado")
  for (const r of await c.candidateStats(db)) console.log(`${String(r.n).padStart(6)}  ${r.status}`)
  const cov = await c.coverage(db)
  console.log("\nOfertas activas por país")
  for (const r of cov.countries) console.log(`${String(r.n).padStart(6)}  ${r.country}`)
  console.log("\nOfertas activas por fuente")
  for (const r of cov.sources) console.log(`${String(r.n).padStart(6)}  ${r.source}`)
} else console.log("Uso: seed <archivo> [origen] | probe [máximo] [--no-promote] | report")
process.exit(0)
