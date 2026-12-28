"use client"

import Link from "next/link"
import { BriefcaseBusinessIcon } from "@/components/icons"
import { alertMark, closedMark, mineMark } from "@/components/jobs/tile-marks"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { ago } from "@/lib/jobs/facts"

export type SavedOffer = { origin: "enlace" | "buscador" | "texto" | "alerta"; collectionId: string | null; note: string | null; id: string; title: string; company: string | null; url: string; status: "vigente" | "finalizada" | "sin_verificar"; savedAt: string; /** cuándo se publicó (la dice la página o, en LinkedIn, el número del enlace) */ postedAt?: string | null; /** fecha límite que dice la oferta (ISO) */ validThrough?: string | null; /** cuándo se detectó que cerró (ISO) */ closedDetectedAt?: string | null; text: string }

const ORIGIN = { enlace: "Desde un enlace", buscador: "Del buscador", texto: "Pegada como texto", alerta: "De una alerta" } as const
const day = (iso: string) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" })
const site = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return "Guardada a mano"
  }
}

/** Abre la vista completa de la oferta (`/mis-ofertas/[id]`). */
export function SavedOfferTile({ o, onSelect, active }: { o: SavedOffer; /** escritorio: se abre el detalle al lado */ onSelect?: (id: string) => void; active?: boolean }) {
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
      className={TILE_TRIGGER}
    >
      <Tile
        glyph={BriefcaseBusinessIcon}
        eyebrow={o.company ?? site(o.url)}
        title={o.title}
        chips={[o.status === "finalizada" ? "Cerrada" : o.status === "vigente" ? "Vigente" : "Sin verificar", ORIGIN[o.origin], o.note ? "Con nota" : ""]}
        detail={o.company ? site(o.url) : undefined}
        when={ago(o.postedAt) ?? `guardada ${ago(o.savedAt) ?? `el ${day(o.savedAt)}`}`}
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
