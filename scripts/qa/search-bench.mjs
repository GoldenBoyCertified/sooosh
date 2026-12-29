// Banco de la búsqueda (lo que ve la persona en producción: solo texto, sin vectores). Para cada consulta, la «verdad» es lo que cualquier persona consideraría relevante, decidido con
// una regla sobre título + habilidades de TODAS las ofertas activas; se mide qué tan bien la búsqueda las encuentra: recall (de las relevantes, cuántas salen en las primeras 30,
// con tope 30) y precisión@10 (de las 10 primeras, cuántas son relevantes). No toca nada: solo lee.
//   node --env-file=.env.local scripts/qa/search-bench.mjs
import "../ts-alias.mjs"
import postgres from "postgres"
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const { searchJobs } = await import("../../lib/jobs/search.ts")
const { getDb } = await import("../../lib/db/index.ts")
const { ALL_REGIONS } = await import("../../lib/jobs/region.ts")
const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
const rows = await sql`select id, title, company, skills, role_family from jobs where status = 'activa'`
const hay = (r) => fold(`${r.title} ${(r.skills ?? []).join(" ")}`)
const Q = [
  ["diseñador ux", /dise\w*.*\b(ux|ui|producto|product)\b|\bux\b|\bui\b|product design/],
  ["ux designer", /\bux\b|\bui\b|product design|dise\w*.*(ux|ui|producto)/],
  ["product designer", /product design|dise\w*.*producto|\bux\b.*design|ui\/ux/],
  ["figma", /figma/],
  ["react", /\breact\b/],
  ["frontend", /front[- ]?end|\breact\b|\bangular\b|\bvue\b/],
  ["desarrollador frontend", /front[- ]?end|\breact\b|\bangular\b|\bvue\b/],
  ["backend python", /(back[- ]?end|python|django|fastapi)/],
  ["data analyst", /data analyst|analista de datos|business intelligence|\bbi\b|power bi|analista.*datos/],
  ["analista de datos", /data analyst|analista de datos|business intelligence|\bbi\b|power bi|analista.*datos/],
  ["ingeniero de datos", /data engineer|ingenier\w* de datos|etl|big data/],
  ["qa", /\bqa\b|quality assurance|tester|pruebas de software|calidad de software/],
  ["devops", /devops|\bsre\b|kubernetes|terraform|docker|ci\/cd/],
  ["product manager", /product manager|gerente de producto|product owner|\bpm\b/],
  ["scrum", /scrum|agile|agil/],
  ["ciberseguridad", /ciberseguridad|cyber|seguridad (de la )?informacion|security|pentest|soc\b/],
  ["machine learning", /machine learning|\bml\b|ia\b|inteligencia artificial|\bai\b|data scientist|cientifico de datos/],
  ["sql", /\bsql\b|postgres|mysql|bases de datos|database/],
  ["java", /\bjava\b(?!script)|spring/],
  ["node", /node\.?js|\bnode\b|nest\.?js|express/],
  ["aws", /\baws\b|amazon web|cloud/],
  ["soporte técnico", /soporte|help ?desk|mesa de ayuda|service desk|it support/],
  ["power bi", /power ?bi|business intelligence|tableau|\bbi\b/],
  ["remoto diseñador", /dise\w*/],
  ["ux research", /ux research|investigaci\w* (ux|de usuarios)|user research|researcher/],
  ["mobile", /mobile|\bios\b|android|flutter|react native|movil/],
  ["fullstack", /full[- ]?stack/],
  ["ingeniero de software", /software|desarrollador|developer|programador/],
  ["analista", /analista|analyst/],
  ["marketing digital", /marketing|seo|sem\b|growth|community|contenido|content/],
  ["diseñador gráfico", /grafic|graphic|dise\w*/],
  ["dsieñador", /dise\w*/], // con error de tipeo
  ["desarollador", /desarrollador|developer|software/], // con error de tipeo
  ["golang", /\bgo\b|golang/],
  ["salesforce", /salesforce|sfdc/],
  ["sap", /\bsap\b/],
  ["wordpress", /wordpress|woocommerce/],
  ["ui/ux", /\bux\b|\bui\b/],
  ["analista funcional", /funcional|functional analyst|business analyst|analista de negocio/],
]
const db = getDb()
let totRecall = 0, totPrec = 0, zero = 0
const lines = []
for (const [q, re] of Q) {
  const truth = new Set(rows.filter((r) => re.test(hay(r))).map((r) => r.id))
  const res = await searchJobs(db, { region: ALL_REGIONS, area: "todas", q, limit: 30 })
  const ids = res.jobs.map((j) => j.id)
  const hit30 = ids.filter((i) => truth.has(i)).length
  const recall = truth.size === 0 ? 1 : hit30 / Math.min(30, truth.size)
  const top10 = ids.slice(0, 10)
  const prec = top10.length ? top10.filter((i) => truth.has(i)).length / top10.length : 0
  totRecall += recall; totPrec += prec; if (!ids.length) zero++
  lines.push(`${q.padEnd(24)} verdad=${String(truth.size).padStart(4)} devuelve=${String(ids.length).padStart(3)} recall@30=${recall.toFixed(2)} prec@10=${prec.toFixed(2)}`)
}
console.log(lines.join("\n"))
console.log(`\nPROMEDIO recall@30=${(totRecall / Q.length).toFixed(3)} prec@10=${(totPrec / Q.length).toFixed(3)} sin resultados=${zero}/${Q.length}`)
await sql.end(); process.exit(0)
