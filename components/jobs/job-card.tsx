import Link from "next/link"
import { ArrowRightIcon, BookmarkIcon, CheckIcon } from "lucide-react"
import { CuratedBadge } from "@/components/magic/curated-badge"
import { NewBadge } from "@/components/jobs/new-badge"
import { ApplyIcon } from "@/components/jobs/apply-icon"
import { GlassPanel } from "@/components/glass-panel"
import { Badge } from "@/components/ui/badge"
import { applyLabel } from "@/lib/jobs/apply"
import { ago, buildFacts, companyLine } from "@/lib/jobs/facts"
import type { RankedJob } from "@/lib/jobs/rank"

/**
 * Tarjeta compacta de una oferta, pensada para una cuadrícula: de arriba abajo, empresa y lugar, título (2 líneas), distintivos, hasta 3 datos
 * clave SOLO si existen, hasta 3 habilidades y, pegado abajo, cómo se postula y hace cuánto se publicó. Toda la tarjeta es un enlace al detalle.
 */
export function JobCard({ job, saved, onOpen }: { job: RankedJob; saved?: boolean; onOpen?: () => void }) {
  const facts = buildFacts(job).filter((f) => f.key !== "publicada").slice(0, 3)
  const when = ago(job.postedAt)
  const subtitle = [companyLine(job), job.locationText].filter(Boolean).join(" · ")
  const badges = job.origin === "manual" || job.isNew || job.fit
  return (
    <li className="min-w-0">
      <Link href={`/ofertas/${job.id}`} onClick={onOpen} className="group block h-full rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <GlassPanel className="flex h-full flex-col gap-2 p-3 transition-colors duration-150 group-hover:bg-muted/40">
          <div className="flex min-w-0 flex-col gap-1">
            {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
            <h2 className="line-clamp-2 text-sm leading-snug font-medium break-words">
              {job.title}
              {saved && (
                <>
                  {" "}
                  <BookmarkIcon className="inline size-3.5 align-text-bottom fill-current text-muted-foreground" aria-hidden />
                  <span className="sr-only"> (guardada)</span>
                </>
              )}
            </h2>
          </div>

          {badges && (
            <div className="flex flex-wrap items-center gap-1">
              {job.origin === "manual" && <CuratedBadge />}
              {job.isNew && <NewBadge />}
              {job.fit && (
                <Badge variant={job.fit.match ? "default" : "secondary"}>
                  {job.fit.match && <CheckIcon data-icon="inline-start" aria-hidden />}
                  {job.fit.match ? `Match ${job.fit.score} %` : `${job.fit.score} % encaje`}
                </Badge>
              )}
            </div>
          )}

          {facts.length > 0 && (
            <dl className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {facts.map((f) => (
                <div key={f.key} className="flex min-w-0 max-w-full">
                  <dt className="sr-only">{f.label}</dt>
                  <dd className="truncate">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}

          {job.skills.length > 0 && (
            <ul className="flex min-w-0 gap-1 overflow-hidden" aria-label="Habilidades">
              {job.skills.slice(0, 3).map((s) => (
                <li key={s} className="min-w-0">
                  <Badge variant="secondary" className="max-w-full">
                    <span className="truncate">{s}</span>
                  </Badge>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/40 pt-2 text-xs text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1">
              <ApplyIcon method={job.apply?.method} className="size-3.5 shrink-0" />
              <span className="truncate">{applyLabel(job.apply)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {when}
              <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </div>
        </GlassPanel>
      </Link>
    </li>
  )
}
