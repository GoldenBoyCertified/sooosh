// Banco de pruebas de la estructuración con IA (solo lectura: no escribe nada en la base).
//   OLLAMA_URL=… OLLAMA_MODEL=qwen2.5:3b-instruct node --env-file-if-exists=.env.local scripts/enrich-bench.mjs [N]
// Toma N (8 por defecto) ofertas activas de la cola, corre `labelCompact` con el modelo configurado y muestra tiempos y lo que habría guardado.
// Sirve para medir si un modelo pequeño cabe en GitHub Actions (workflow `Banco de pruebas de la IA`). Registrar los resultados en docs/BENCHMARKS.md.
import "./ts-alias.mjs"
const N = Number(process.argv[2] ?? 8)
const { getDb } = await import("../lib/db/index.ts")
const { jobEnrichment, jobs } = await import("../lib/db/schema.ts")
const { labelCompact } = await import("../lib/enrich/lines.ts")
const { enrichByRules } = await import("../lib/enrich/rules.ts")
const { and, eq, sql } = await import("drizzle-orm")
const rows = await getDb().select({ text: jobEnrichment.text, title: jobs.title, company: jobs.company, offer: jobs.offer }).from(jobEnrichment).innerJoin(jobs, eq(jobs.id, jobEnrichment.jobId)).where(and(eq(jobEnrichment.status, "pendiente"), eq(jobs.status, "activa"))).orderBy(sql`random()`).limit(N * 3)
const hard = rows.filter((r) => r.text && !enrichByRules(r.offer, r.text)).slice(0, N) // solo las que las reglas NO resuelven: las que de verdad necesitan modelo
console.log(`Modelo: ${process.env.OLLAMA_MODEL} · ofertas difíciles: ${hard.length}`)
const times = []
for (const r of hard) {
  const t = Date.now()
  try {
    const res = await labelCompact(r.title, r.company ?? undefined, r.text)
    const ms = Date.now() - t
    times.push(ms)
    const o = res.offer
    console.log(`${String(Math.round(ms / 1000)).padStart(4)} s · ${res.fragments} fragmentos (${res.chars} car.) · req ${o?.requirements.length ?? 0} · tareas ${o?.responsibilities.length ?? 0} · deseables ${o?.niceToHave.length ?? 0} · ${r.title.slice(0, 50)}`)
    if (o) console.log("      ej. requisito:", (o.requirements[0] ?? o.responsibilities[0] ?? "—").slice(0, 100))
  } catch (e) {
    console.log(`  ERROR ${(e.message ?? e).toString().slice(0, 120)}`)
  }
}
if (times.length) { const avg = times.reduce((a, b) => a + b, 0) / times.length; console.log(`\nPromedio: ${(avg / 1000).toFixed(1)} s por oferta · en 40 min caben ≈ ${Math.floor((40 * 60_000) / avg)} ofertas`) }
process.exit(0)
