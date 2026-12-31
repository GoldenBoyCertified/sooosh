"use client"

import { memo } from "react"
import Link from "next/link"
import { BookmarkIcon } from "@/components/icons"
import { curatedMark, fitMark, ghostMark, mailMark, newMark, qualityMark, talentPoolMark } from "@/components/jobs/tile-marks"
import type { TileBadge } from "@/components/magic/tile-badges"
import { SwipeToSave } from "@/components/motion/swipe-to-save"
import { saveAction } from "@/lib/profile/job-actions"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { badgeDate, buildFacts, postedWhen, savedWhen, companyLine, sourceLabel } from "@/lib/jobs/facts"
import { emailsOf } from "@/lib/jobs/apply"
import { cardSummary } from "@/lib/jobs/snippet"
import { isTalentPool, qualitySignal } from "@/lib/jobs/quality"
import type { RankedJob } from "@/lib/jobs/rank"

/**
 * Una oferta en la cuadrícula: empresa, título, lugar y modalidad, UN dato (salario y, si no hay, experiencia) y UNA marca (encaje, selección de
 * Sooosh o «Nueva», en ese orden). El resto (habilidades, cómo se postula, fecha) está en el detalle.
 */
/** «Argentina, Brazil, Canada, Colombia, Mexico, Uruguay» → «Argentina, Brazil +4»: la tarjeta no es el lugar de una lista larga (el detalle la trae completa). */
const shortPlace = (p?: string | null) => {
  const parts = (p ?? "").split(/[,;·]/).map((x) => x.trim()).filter(Boolean)
  return parts.length > 2 ? `${parts.slice(0, 2).join(", ")} +${parts.length - 2}` : parts.join(", ") || undefined
}

export const JobCard = memo(function JobCard({ job, saved, savedAt, onOpen, onSelect, active, position }: { job: RankedJob; saved?: boolean; /** cuándo la guardó la persona (ISO): en «Guardados» manda sobre la fecha de publicación */ savedAt?: string | null; /** se llama al abrirla, con la oferta y su posición en la lista (una función ESTABLE: así la tarjeta no se vuelve a dibujar con cada letra del buscador) */ onOpen?: (job: RankedJob, position: number) => void; /** escritorio: en vez de ir a otra pantalla, se abre el detalle al lado */ onSelect?: (id: string) => void; active?: boolean; position?: number }) {
  const facts = buildFacts(job)
  const value = (key: string) => facts.find((f) => f.key === key)?.value
  const mode = value("modalidad")
  const emails = emailsOf(job.apply)
  // Una oferta que revisó y cargó una persona de Sooosh nunca se marca «Poca información».
  const q = qualitySignal(job.quality, job.title)
  const quality = q === "poor" && job.origin === "manual" ? null : q
  const badges = [job.fit && fitMark(job.fit), job.ghost && job.ghost.level !== "none" && ghostMark(job.ghost.level), job.origin === "manual" && curatedMark, isTalentPool(job.title) && talentPoolMark, emails.length > 0 && mailMark(emails), job.isNew && newMark, ...(quality ? [qualityMark(quality, job.qualityWhy)] : [])].filter((b): b is TileBadge => !!b)
  return (
    <li className="min-w-0">
      <SwipeToSave saved={!!saved} onToggle={() => saveAction(job.id, { undo: true })}>
      <Link href={`/ofertas/${job.id}`} aria-current={active || undefined}
        onClick={(e) => {
          onOpen?.(job, position ?? 0)
          if (onSelect && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
            e.preventDefault()
            onSelect(job.id)
          }
        }}
        className={TILE_TRIGGER}
      >
        <Tile
          eyebrow={companyLine(job) || sourceLabel(job.sourceName)}
          when={savedAt ? savedWhen(savedAt) : badgeDate(job.postedAt)}
          highlights={[value("salario")].filter((x): x is string => !!x)}
          chips={[savedAt ? postedWhen(job.postedAt) : undefined, value("nivel"), value("exp"), mode, value("contrato") === "Tiempo completo" ? undefined : value("contrato"), ...job.skills.slice(0, 2)].filter((x): x is string => !!x)}
          summary={cardSummary(job.offer, job.description)}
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
          detail={shortPlace(job.locationText)}
          active={active}
          badges={badges}
        />
      </Link>
      </SwipeToSave>
    </li>
  )
})
