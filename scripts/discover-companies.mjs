// Busca tableros públicos de empresas de tecnología y muestra los que hoy tienen vacantes del sector para Latinoamérica (o España). `--apply` los suma al directorio.
//   node --env-file=.env.local scripts/discover-companies.mjs nombre1 nombre2 … [--apply]
import "./ts-alias.mjs"
const { getDb } = await import("../lib/db/index.ts")
const { listCompanies, addCompany } = await import("../lib/sources/companies.ts")
const { externalToDraft } = await import("../lib/sources/normalize.ts")
const { isTechFamily } = await import("../lib/jobs/classify.ts")
const { fetchGreenhouse } = await import("../lib/sources/adapters/greenhouse.ts")
const { fetchLever } = await import("../lib/sources/adapters/lever.ts")
const { fetchAshby } = await import("../lib/sources/adapters/ashby.ts")
const { fetchRecruitee } = await import("../lib/sources/adapters/recruitee.ts")
const { fetchSmartRecruiters } = await import("../lib/sources/adapters/smartrecruiters.ts")
const FETCH = { greenhouse: fetchGreenhouse, lever: fetchLever, ashby: fetchAshby, recruitee: fetchRecruitee, smartrecruiters: fetchSmartRecruiters }

const apply = process.argv.includes("--apply")
const slugs = process.argv.slice(2).filter((a) => !a.startsWith("--"))
const db = getDb()
const have = new Set((await listCompanies(db)).map((c) => `${c.ats}:${c.token.toLowerCase()}`))
const limited = new Set()
for (const slug of slugs) {
  for (const [ats, fetcher] of Object.entries(FETCH)) {
    if (have.has(`${ats}:${slug}`) || limited.has(ats)) continue
    await new Promise((r) => setTimeout(r, 400))
    try {
      const { jobs } = await fetcher(slug, slug)
      const hits = jobs.map((j) => externalToDraft(j)?.draft).filter((d) => d && isTechFamily(d.roleFamily))
      if (!hits.length) continue
      console.log(`${ats}:${slug} · ${hits.length} · ${hits.slice(0, 3).map((d) => `${d.title.slice(0, 40)} [${d.country ?? d.locationText ?? "LATAM"}]`).join(" | ")}`)
      if (apply) await addCompany(db, { ats, token: slug, note: "hallada por scripts/discover-companies.mjs" })
    } catch (e) {
      if (/429/.test(e.message)) limited.add(ats) // si piden esperar, no se insiste
    }
  }
}
if (limited.size) console.log("Pidieron esperar:", [...limited].join(", "))
process.exit(0)
