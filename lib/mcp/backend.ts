import type { Db } from "@/lib/db"
import { getJobCard, searchJobs, type JobCard } from "@/lib/jobs/search"
import { formatSalary } from "@/lib/jobs/salary"
import type { WorkMode } from "@/lib/jobs/draft"
import { LEVEL_IDS } from "@/lib/jobs/filters"
import { addLink } from "@/lib/offer/add-link"
import { listTrackedOffers } from "@/lib/tracking/store"
import { buildWeek } from "@/lib/week/summary"
import type { JobDetail, JobSummary, McpBackend, SavedSummary } from "./server"

const SITE = "https://sooosh.vercel.app"
const DESCRIPTION_MAX = 4000

export function summarize(j: JobCard): JobSummary {
  return {
    id: j.id,
    titulo: j.title,
    empresa: j.company,
    ubicacion: j.locationText ?? j.country,
    modalidad: j.workMode,
    contrato: j.employmentType,
    nivel: j.seniority,
    publicada: j.postedAt ?? j.createdAt,
    salario: j.salary ? formatSalary(j.salary) : null,
    habilidades: j.skills.slice(0, 8),
    enlace: `${SITE}/ofertas/${j.id}`,
    ...(j.ghost && j.ghost.level !== "none" ? { senalFantasma: j.ghost.reasons } : {}),
  }
}

export function detail(j: JobCard): JobDetail {
  const apply = j.apply
  return {
    ...summarize(j),
    descripcion: (j.description ?? []).join("\n").slice(0, DESCRIPTION_MAX),
    comoPostular: apply ? [apply.method, apply.platform, apply.url ?? apply.email].filter(Boolean).join(" · ") : null,
  }
}

/** La conexión real del servidor MCP con la app, siempre para UNA persona (`userId` sale de la clave, nunca de lo que mande el asistente). */
export function realBackend(db: Db, userId: string, signal?: AbortSignal): McpBackend {
  return {
    async search(p) {
      // Sin `embedding` la búsqueda es léxica: rápida y no depende de la IA local.
      const r = await searchJobs(db, { region: p.region, q: p.q, mode: p.mode as WorkMode | undefined, levels: p.level && (LEVEL_IDS as readonly string[]).includes(p.level) ? [p.level] : undefined, withSalary: p.withSalary, area: "tecnologia", limit: p.limit })
      return { total: r.total, jobs: r.jobs.slice(0, p.limit).map(summarize) }
    },
    async job(id) {
      const j = await getJobCard(db, id)
      return j ? detail(j) : null
    },
    async saved(limit) {
      const all = await listTrackedOffers(db, userId)
      return all.slice(0, limit).map<SavedSummary>((o) => ({ id: o.id, titulo: o.title, empresa: o.company, estado: o.status, guardada: o.savedAt, fechaLimite: o.validThrough, enlace: `${SITE}/mis-ofertas/${o.id}` }))
    },
    async week() {
      const all = await listTrackedOffers(db, userId)
      const w = buildWeek(all.filter((o) => o.origin !== "alerta").map((o) => ({ id: o.id, title: o.title, company: o.company, status: o.status, savedAt: o.savedAt, validThrough: o.validThrough, closedDetectedAt: o.closedDetectedAt })))
      const dias = (i: { id: string; title: string; company: string | null; days: number }) => ({ titulo: i.title, empresa: i.company, dias: i.days, enlace: `${SITE}/mis-ofertas/${i.id}` })
      return { cierranPronto: w.closingSoon.map(dias), cerraronEstaSemana: w.closedRecently.map(dias), llevanTiempoGuardadas: w.stale.map(dias), guardadasEstaSemana: w.savedThisWeek }
    },
    async saveLink(url) {
      const r = await addLink(userId, { url }, signal)
      const b = r.body as { error?: string; created?: boolean; title?: string; kind?: string; needsPage?: boolean }
      if (r.status >= 400 || b.error) return { ok: false, mensaje: b.error ?? "No se pudo guardar." }
      if (b.needsPage) return { ok: false, mensaje: "Esa página pide iniciar sesión y no se pudo leer. Guárdala desde el Atajo o pega su texto en Sooosh." }
      return { ok: true, titulo: b.title, yaLaTenias: b.created === false, mensaje: b.created === false ? "Ya la tenías guardada." : "Guardada en Sooosh." }
    },
  }
}
