"use client"

import Link from "next/link"
import { ExternalLinkIcon } from "lucide-react"
import { toast } from "sonner"
import { removeOffer } from "@/app/mis-ofertas/actions"
import { MineBadge } from "@/components/jobs/mine-badge"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export type SavedOffer = { id: string; title: string; company: string | null; url: string; status: "vigente" | "finalizada" | "sin_verificar"; savedAt: string; text: string }

const day = (iso: string) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" })
const site = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return "Guardada a mano"
  }
}

export function SavedOfferTile({ o, onOpen }: { o: SavedOffer; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={TILE_TRIGGER}>
      <Tile
        eyebrow={o.company ?? site(o.url)}
        title={o.title}
        detail={`Enlace de ${site(o.url)}`}
        datum={`Guardada el ${day(o.savedAt)}`}
        mark={
          <span className="flex items-center gap-1">
            {o.status === "finalizada" && <Badge variant="destructive">Cerrada</Badge>}
            <MineBadge />
          </span>
        }
      />
    </button>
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

/** Lo guardado de una oferta de enlace: su texto, el original y quitarla. */
export function SavedOfferDialog({ offer: o, onClose, onRemoved }: { offer: SavedOffer | null; onClose: () => void; onRemoved: (id: string) => void }) {
  async function remove(id: string) {
    if (!(await removeOffer(id))) return void toast.error("No pudimos quitarla. Inténtalo de nuevo.")
    onRemoved(id)
    onClose()
  }
  return (
    <Dialog open={!!o} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-4/5 flex-col gap-6">
        <DialogHeader>
          <DialogTitle>{o?.title}</DialogTitle>
        </DialogHeader>
        {o && (
          <>
            <p className="min-h-0 overflow-y-auto text-sm whitespace-pre-line break-words text-muted-foreground">{o.text}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="ghost" className="pointer-coarse:h-11" onClick={() => void remove(o.id)}>
                Quitar
              </Button>
              <Link href="/mis-ofertas" className={buttonVariants({ variant: "secondary", className: "pointer-coarse:h-11" })}>
                <span className="truncate">Organizar</span>
              </Link>
              <a href={o.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: "pointer-coarse:h-11" })}>
                <ExternalLinkIcon data-icon="inline-start" aria-hidden />
                <span className="truncate">Abrir original</span>
              </a>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
