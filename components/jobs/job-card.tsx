"use client"

import Link from "next/link"
import { BookmarkIcon, BriefcaseBusinessIcon } from "@/components/icons"
import { curatedMark, fitMark, ghostMark, newMark } from "@/components/jobs/tile-marks"
import type { TileBadge } from "@/components/magic/tile-badges"
import { SwipeToSave } from "@/components/motion/swipe-to-save"
import { saveAction } from "@/lib/profile/job-actions"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { ago, buildFacts, companyLine, sourceLabel } from "@/lib/jobs/facts"
import type { RankedJob } from "@/lib/jobs/rank"

/**
 * Una oferta en la cuadrícula: empresa, título, lugar y modalidad, UN dato (salario y, si no hay, experiencia) y UNA marca (encaje, selección de
 * Sooosh o «Nueva», en ese orden). El resto (habilidades, cómo se postula, fecha) está en el detalle.
 */
export function JobCard({ job, saved, onOpen, onSelect, active }: { job: RankedJob; saved?: boolean; onOpen?: () => void; /** escritorio: en vez de ir a otra pantalla, se abre el detalle al lado */ onSelect?: (id: string) => void; active?: boolean }) {
  const facts = buildFacts(job)
  const value = (key: string) => facts.find((f) => f.key === key)?.value
  const mode = value("modalidad")
  const where = [job.locationText, mode && !job.locationText?.toLowerCase().includes(mode.toLowerCase()) ? mode : null].filter(Boolean).join(" · ")
  const badges = [job.fit && fitMark(job.fit), job.ghost && job.ghost.level !== "none" && ghostMark(job.ghost.level), job.origin === "manual" && curatedMark, job.isNew && newMark].filter((b): b is TileBadge => !!b)
  return (
    <li className="min-w-0">
      <SwipeToSave saved={!!saved} onToggle={() => saveAction(job.id, { undo: true })}>
      <Link href={`/ofertas/${job.id}`} aria-current={active || undefined}
        onClick={(e) => {
          onOpen?.()
          if (onSelect && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
            e.preventDefault()
            onSelect(job.id)
          }
        }}
        className={TILE_TRIGGER}
      >
        <Tile
          glyph={BriefcaseBusinessIcon}
          eyebrow={companyLine(job) || sourceLabel(job.sourceName)}
          when={ago(job.postedAt)}
          meta={[value("nivel"), value("contrato")].filter(Boolean).join(" · ") || undefined}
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
          datum={value("salario") ?? (value("nivel") || value("contrato") ? undefined : value("exp"))}
          active={active}
          badges={badges}
        />
      </Link>
      </SwipeToSave>
    </li>
  )
}
