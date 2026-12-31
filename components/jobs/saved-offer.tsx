"use client"

import { cn } from "@/lib/utils"
import Link from "next/link"
import { alertMark, closedMark, ghostMark, mailMark, mineMark, newMark, qualityMark, talentPoolMark } from "@/components/jobs/tile-marks"
import type { TileBadge } from "@/components/magic/tile-badges"
import { emailsOf } from "@/lib/jobs/apply"
import { assessGhost } from "@/lib/jobs/ghost"
import { isTalentPool, qualitySignal, scoreJob } from "@/lib/jobs/quality"
import type { OfferCard } from "@/lib/jobs/offer-card"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { useMemo } from "react"
import type { Offer } from "@/lib/schemas/offer"
import { postedWhen, savedWhen, yearsLabel } from "@/lib/jobs/facts"
import { offerCardFor } from "@/lib/jobs/offer-card"
import { formatSalary } from "@/lib/jobs/salary"
import { cardSummary } from "@/lib/jobs/snippet"

export type SavedOffer = { origin: "enlace" | "buscador" | "texto" | "alerta"; collectionId: string | null; note: string | null; id: string; title: string; company: string | null; url: string; status: "vigente" | "finalizada" | "sin_verificar"; savedAt: string; /** cuándo se publicó (la dice la página o, en LinkedIn, el número del enlace) */ postedAt?: string | null; /** fecha límite que dice la oferta (ISO) */ validThrough?: string | null; /** cuándo se detectó que cerró (ISO) */ closedDetectedAt?: string | null; text: string; offer: Offer }

const site = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return "Guardada a mano"
  }
}

/** Abre la vista completa de la oferta (`/mis-ofertas/[id]`). */
const MODE = { remoto: "Remoto", hibrido: "Híbrido", presencial: "Presencial" } as const
const LEVEL: Record<string, string> = { practicante: "Practicante", junior: "Junior", "semi-senior": "Semi-senior", senior: "Senior", lead: "Líder", directivo: "Directivo" }

/**
 * Las marcas de una oferta guardada: las mismas que las del buscador (ver «Marcas en las ofertas guardadas» en `docs/DESIGN-SYSTEM.md`). Todo se calcula aquí, con las reglas
 * de siempre y sin tocar la base: el puntaje de calidad sale de `scoreJob` con lo que la oferta guardada trae.
 */
export function savedBadges(o: SavedOffer, card: OfferCard): TileBadge[] {
  const emails = emailsOf(card.apply)
  const signal = (() => {
    try {
      const q = scoreJob({ title: o.title, company: o.company, locationText: card.locationText, workMode: card.workMode, employmentType: card.employmentType, seniority: card.seniority, skills: card.skills, salary: card.salary, apply: card.apply, offer: { ...o.offer, description: card.description ?? [] }, postedAt: o.postedAt, createdAt: o.savedAt, origin: "manual", sourceKey: null })
      const kind = qualitySignal(q.score, o.title)
      return kind ? qualityMark(kind, q.why) : null
    } catch {
      return null // una oferta rara no debe tumbar la lista
    }
  })()
  // «Nueva»: se publicó hace menos de 48 h (la fecha que dice la oferta; sin fecha no se afirma nada). «Fantasma»: las mismas reglas del buscador, solo con lo que se sabe de una oferta guardada.
  const posted = o.postedAt ? Date.parse(o.postedAt) : NaN
  const isNew = Number.isFinite(posted) && Date.now() - posted < 48 * 3_600_000
  const ghost = assessGhost({ ageDays: Number.isFinite(posted) ? Math.max(0, Math.floor((Date.now() - posted) / 86_400_000)) : null, closedCopies: 0, company: o.company })
  return [
    ...(o.status === "finalizada" ? [closedMark] : []),
    ...(ghost.level !== "none" ? [ghostMark(ghost.level)] : []),
    o.origin === "alerta" ? alertMark : mineMark(),
    ...(isTalentPool(o.title) ? [talentPoolMark] : []),
    ...(emails.length > 0 ? [mailMark(emails)] : []),
    ...(isNew ? [newMark] : []),
    ...(signal ? [signal] : []),
  ]
}

export function SavedOfferTile({ o, onSelect, active, whenText, dim, danger }: { o: SavedOffer; /** en lugar de «Guardada hoy» (p. ej. «Cerró hace 2 días») */ whenText?: string; /** tarjeta opaca (ofertas cerradas) */ dim?: boolean; /** título en rojo (ofertas cerradas) */ danger?: boolean; /** escritorio: se abre el detalle al lado */ onSelect?: (id: string) => void; active?: boolean }) {
  // Los mismos datos que muestra el detalle (reglas, sin IA): así una oferta guardada se ve igual de completa que una del buscador.
  const card = useMemo(() => offerCardFor(o.offer, o.text, o.url), [o.offer, o.text, o.url])
  const badges = useMemo(() => savedBadges(o, card), [o, card])
  const exp = yearsLabel(o.offer.yearsExperience)
  const place = card.locationText?.split(",").map((x) => x.trim()).filter(Boolean)
  return (
    <Link
      href={`/mis-ofertas/${o.id}`}
      aria-current={active || undefined}
      onClick={(e) => {
        if (onSelect && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
          e.preventDefault()
          onSelect(o.id)
        }
      }}
      className={cn(TILE_TRIGGER, dim && "opacity-60")}
    >
      <Tile
        eyebrow={o.company ?? site(o.url)}
        title={danger ? <span className="text-destructive">{o.title}</span> : o.title}
        summary={cardSummary(o.offer, card.description)}
        highlights={card.salary && (card.salary.min || card.salary.max) ? [formatSalary(card.salary)] : []}
        chips={[postedWhen(o.postedAt) ?? "", card.seniority ? LEVEL[card.seniority] : "", exp ?? "", card.workMode ? MODE[card.workMode] : "", card.employmentType && card.employmentType !== "Tiempo completo" ? card.employmentType : "", ...card.skills.slice(0, 2), o.status === "sin_verificar" ? "Sin verificar" : "", o.note ? "Con nota" : ""]}
        detail={place && place.length ? (place.length > 2 ? `${place.slice(0, 2).join(", ")} +${place.length - 2}` : place.join(", ")) : o.company ? site(o.url) : undefined}
        when={whenText ?? savedWhen(o.savedAt)}
        active={active}
        badges={badges}
      />
    </Link>
  )
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
const RECENT_MS = 14 * 86_400_000

/**
 * Cuáles de las agregadas por la persona van en la cuadrícula de «Ofertas»: buscando, todas las que coinciden (cargo, empresa o texto); sin
 * buscar, las de los últimos 14 días (las demás quedan en «Guardados»). Vienen de la más nueva a la más vieja.
 */
export function mineFor(offers: SavedOffer[], query: string, now = Date.now()): SavedOffer[] {
  const needle = plain(query.trim())
  if (needle) return offers.filter((o) => plain(`${o.title} ${o.company ?? ""} ${o.text}`).includes(needle))
  return offers.filter((o) => now - Date.parse(o.savedAt) < RECENT_MS)
}
