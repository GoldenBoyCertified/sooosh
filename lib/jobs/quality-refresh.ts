import { inArray, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { scoreJob } from "./quality"

/**
 * Recalcula el puntaje de calidad de las ofertas activas (la frescura cambia cada día; la ingesta solo lo recalcula en lo que vuelve a leer).
 * Solo escribe lo que cambió, así no gasta escrituras en la base. Nunca lanza: si algo falla, el puntaje anterior se queda.
 */
export async function refreshQuality(db: Db, now: number = Date.now()): Promise<{ checked: number; changed: number }> {
  let checked = 0
  let changed = 0
  try {
    const rows = await db.select({ id: jobs.id, title: jobs.title, company: jobs.company, country: jobs.country, locationText: jobs.locationText, workMode: jobs.workMode, employmentType: jobs.employmentType, seniority: jobs.seniority, roleFamily: jobs.roleFamily, skills: jobs.skills, salary: jobs.salary, apply: jobs.apply, offer: jobs.offer, postedAt: jobs.postedAt, createdAt: jobs.createdAt, lastSeenAt: jobs.lastSeenAt, sourceKey: jobs.sourceKey, origin: jobs.origin, linkCheckedAt: jobs.linkCheckedAt, linkStrikes: jobs.linkStrikes, quality: jobs.quality, qualityWhy: jobs.qualityWhy }).from(jobs).where(inArray(jobs.status, ["activa", "oculta"]))
    const todo: { id: string; score: number; why: string[] }[] = []
    for (const r of rows) {
      checked++
      try {
        const q = scoreJob({ ...r, apply: r.apply as never, offer: r.offer as never }, now)
        if (q.score !== r.quality || q.why.join("|") !== (r.qualityWhy ?? []).join("|")) todo.push({ id: r.id, ...q })
      } catch {
        // una oferta rara no detiene el barrido
      }
    }
    const B = 400
    for (let i = 0; i < todo.length; i += B) {
      const c = todo.slice(i, i + B)
      await db.execute(sql`update public.jobs j set quality = v.q, quality_why = string_to_array(v.w, '|') from (select unnest(${sql.raw(`ARRAY[${c.map((x) => `'${x.id}'`).join(",")}]::uuid[]`)}) id, unnest(${sql.raw(`ARRAY[${c.map((x) => x.score).join(",")}]::int[]`)}) q, unnest(${sql.raw(`ARRAY[${c.map((x) => `'${x.why.join("|").replace(/'/g, "''")}'`).join(",")}]::text[]`)}) w) v where j.id = v.id`)
      changed += c.length
    }
  } catch {
    // el puntaje es informativo: si falla, no detiene la sincronización
  }
  return { checked, changed }
}
