"use client"

import { cn } from "@/lib/utils"
import Link from "next/link"
import { alertMark, closedMark, mineMark } from "@/components/jobs/tile-marks"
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

export function SavedOfferTile({ o, onSelect, active, whenText, dim, danger }: { o: SavedOffer; /** en lugar de «Guardada hoy» (p. ej. «Cerró hace 2 días») */ whenText?: string; /** tarjeta opaca (ofertas cerradas) */ dim?: boolean; /** título en rojo (ofertas cerradas) */ danger?: boolean; /** escritorio: se abre el detalle al lado */ onSelect?: (id: string) => void; active?: boolean }) {
  // Los mismos datos que muestra el detalle (reglas, sin IA): así una oferta guardada se ve igual de completa que una del buscador.
  const card = useMemo(() => offerCardFor(o.offer, o.text, o.url), [o.offer, o.text, o.url])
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
        badges={[...(o.status === "finalizada" ? [closedMark] : []), o.origin === "alerta" ? alertMark : mineMark()]}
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
