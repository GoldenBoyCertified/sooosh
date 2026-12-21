// Qué tienen las páginas de empleo propias de las candidatas: JSON-LD, enlaces a vacantes y a qué sitio ajeno mandan.
//   node --env-file=.env.local scripts/inspect-careers.mjs
import "./ts-alias.mjs"
const { getDb } = await import("../lib/db/index.ts")
const { companyCandidates } = await import("../lib/db/schema.ts")
const { inspectCareers } = await import("../lib/sources/career-page.ts")
const { and, eq, isNotNull, isNull } = await import("drizzle-orm")

const rows = await getDb()
  .select()
  .from(companyCandidates)
  .where(and(eq(companyCandidates.status, "pagina_hallada"), isNotNull(companyCandidates.careersUrl), isNull(companyCandidates.ats)))
for (const r of rows) {
  await new Promise((res) => setTimeout(res, 800))
  const i = await inspectCareers(r.careersUrl).catch((e) => ({ error: String(e.message).slice(0, 80) }))
  console.log(JSON.stringify({ name: r.name, url: r.careersUrl, ...i }))
}
process.exit(0)
