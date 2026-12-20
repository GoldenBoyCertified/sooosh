import Link from "next/link"
import { BookmarkIcon, CheckIcon } from "lucide-react"
import { CuratedBadge } from "@/components/magic/curated-badge"
import { NewBadge } from "@/components/jobs/new-badge"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { Badge } from "@/components/ui/badge"
import { buildFacts, companyLine } from "@/lib/jobs/facts"
import type { RankedJob } from "@/lib/jobs/rank"

/**
 * Una oferta en la cuadrícula: empresa, título, lugar y modalidad, UN dato (salario y, si no hay, experiencia) y UNA marca (encaje, selección de
 * Sooosh o «Nueva», en ese orden). El resto (habilidades, cómo se postula, fecha) está en el detalle.
 */
export function JobCard({ job, saved, onOpen }: { job: RankedJob; saved?: boolean; onOpen?: () => void }) {
  const facts = buildFacts(job)
  const value = (key: string) => facts.find((f) => f.key === key)?.value
  const mode = value("modalidad")
  const where = [job.locationText, mode && !job.locationText?.toLowerCase().includes(mode.toLowerCase()) ? mode : null].filter(Boolean).join(" · ")
  const mark = job.fit ? (
    <Badge variant={job.fit.match ? "default" : "secondary"}>
      {job.fit.match && <CheckIcon data-icon="inline-start" aria-hidden />}
      {job.fit.match ? `Match ${job.fit.score} %` : `${job.fit.score} % encaje`}
    </Badge>
  ) : job.origin === "manual" ? (
    <CuratedBadge />
  ) : job.isNew ? (
    <NewBadge />
  ) : null
  return (
    <li className="min-w-0">
      <Link href={`/ofertas/${job.id}`} onClick={onOpen} className={TILE_TRIGGER}>
        <Tile
          eyebrow={companyLine(job)}
          title={
            <>
              {job.title}
              {saved && (
                <>
                  {" "}
                  <BookmarkIcon className="inline size-3.5 align-text-bottom fill-current text-muted-foreground" aria-hidden />
                  <span className="sr-only"> (guardada)</span>
                </>
              )}
            </>
          }
          detail={where}
          datum={value("salario") ?? value("exp")}
          mark={mark}
        />
      </Link>
    </li>
  )
}
