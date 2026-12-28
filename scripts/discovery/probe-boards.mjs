// Sondea tableros públicos de empleo por nombre de empresa. Un pedido por segundo por sistema, identificado como SoooshBot.
// node scripts/discovery/probe-boards.mjs [salida.json]  — solo LEE; no escribe en la base.
import { readFileSync, writeFileSync } from "node:fs"
import { NAMES } from "./names.mjs"

const UA = "SoooshBot/0.1 (buscador de ofertas; contacto en la web)"
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
const slugs = (n) => { const w = fold(n).replace(/[^a-z0-9 ]+/g, " ").trim().split(/\s+/); return [...new Set([w.join(""), w.join("-")])].filter((x) => x.length >= 3) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const known = new Set(JSON.parse(readFileSync(process.env.KNOWN ?? "/dev/null", "utf8") || "[]"))

const SYS = {
  greenhouse: { url: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`, n: (j) => j.jobs?.length ?? 0 },
  lever: { url: (s) => `https://api.lever.co/v0/postings/${s}?mode=json`, n: (j) => (Array.isArray(j) ? j.length : 0) },
  ashby: { url: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}`, n: (j) => j.jobs?.length ?? 0 },
  workable: { url: (s) => `https://apply.workable.com/api/v1/widget/accounts/${s}`, n: (j) => j.jobs?.length ?? 0 },
  smartrecruiters: { url: (s) => `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=1`, n: (j) => j.totalFound ?? 0 },
  recruitee: { url: (s) => `https://${s}.recruitee.com/api/offers/`, n: (j) => j.offers?.length ?? 0 },
}
const hits = []
async function lane(ats, queue) {
  const sys = SYS[ats]
  for (const { name, slug } of queue) {
    if (known.has(`${ats}:${slug}`)) continue
    try {
      const r = await fetch(sys.url(slug), { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(15000) })
      if (r.status === 429) { await sleep(10000); continue }
      if (r.ok) { const j = await r.json().catch(() => null); const n = j ? sys.n(j) : 0; if (n > 0) { hits.push({ ats, token: slug, name, jobs: n }); console.log("HIT", ats, slug, n) } }
    } catch { /* sin respuesta */ }
    await sleep(1000)
  }
}
const queue = NAMES.flatMap((name) => slugs(name).map((slug) => ({ name, slug })))
await Promise.all(Object.keys(SYS).map((ats) => lane(ats, queue)))
writeFileSync(process.argv[2] ?? "hits.json", JSON.stringify(hits, null, 1))
console.log("listo", hits.length, "tableros con ofertas")
