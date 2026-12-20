"use client"

import { ExternalLinkIcon } from "lucide-react"
import { toast } from "sonner"
import { MineBadge } from "@/components/jobs/mine-badge"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { CompanyCard } from "@/lib/sources/directory"

export const offersLabel = (n: number) => `${n.toLocaleString("es-CO")} ${n === 1 ? "oferta" : "ofertas"}`
const day = (iso: string) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" })

export function CompanyTile({ c, mine, onOpen }: { c: CompanyCard; /** la sigue la persona */ mine?: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={TILE_TRIGGER}>
      <Tile
        eyebrow={`Empresa · ${c.platform}`}
        title={c.name}
        detail={c.countries.map((x) => x.name).join(" · ") || "Sin ofertas activas"}
        datum={offersLabel(c.offers)}
        mark={
          <span className="flex items-center gap-1">
            {c.problem && <Badge variant="destructive">Con fallos</Badge>}
            {mine && <MineBadge />}
          </span>
        }
      />
    </button>
  )
}

/** La ficha de una empresa: de dónde sale, cómo se lee, su tablero y seguirla o dejar de seguirla. */
export function CompanyDialog({ company: c, followed, onClose, onFollow }: { company: CompanyCard | null; followed: boolean; onClose: () => void; onFollow: (c: CompanyCard, follow: boolean) => void }) {
  const rows = c
    ? [
        ["Plataforma", c.platform],
        ["Ofertas activas", String(c.offers)],
        ["Nuevas en 48 h", String(c.new48)],
        ["Con salario", String(c.salary)],
        ["Última lectura", c.lastReadAt ? day(c.lastReadAt) : "Aún sin leer"],
        ["La seguimos desde", day(c.addedAt)],
        ["Cómo la hallamos", c.origin],
      ]
    : []
  async function toggle(company: CompanyCard) {
    const res = await fetch(`/api/companies?id=${company.id}`, { method: followed ? "DELETE" : "PUT" }).catch(() => null)
    if (!res?.ok) return void toast.error("No pudimos guardar el cambio. Inténtalo de nuevo.")
    onFollow(company, !followed)
  }
  return (
    <Dialog open={!!c} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex flex-col gap-6">
        <DialogHeader>
          <DialogTitle>{c?.name}</DialogTitle>
        </DialogHeader>
        {c && (
          <>
            <dl className="flex flex-col gap-2 text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6">
                  <dt className="shrink-0 text-muted-foreground">{label}</dt>
                  <dd className="min-w-0 text-right break-words">{value}</dd>
                </div>
              ))}
            </dl>
            {c.problem && <p className="text-sm text-destructive">{c.problem}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {c.url && (
                <a href={c.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "secondary", className: "pointer-coarse:h-11" })}>
                  <ExternalLinkIcon data-icon="inline-start" aria-hidden />
                  <span className="truncate">Abrir tablero</span>
                </a>
              )}
              <Button variant={followed ? "ghost" : "default"} className="pointer-coarse:h-11" onClick={() => void toggle(c)}>
                {followed ? "Dejar de seguir" : "Seguir empresa"}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
