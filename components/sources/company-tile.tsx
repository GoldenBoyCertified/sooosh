"use client"

import { forgetShared } from "@/lib/client/shared-get"
import { Building2Icon, ExternalLinkIcon } from "@/components/icons"
import { toast } from "sonner"
import { mineMark, problemMark } from "@/components/jobs/tile-marks"
import { ago } from "@/lib/jobs/facts"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { CompanyCard } from "@/lib/sources/directory"

export const offersLabel = (n: number) => `${n.toLocaleString("es-CO")} ${n === 1 ? "oferta" : "ofertas"}`
const day = (iso: string) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" })

export function CompanyTile({ c, mine, onOpen, active }: { c: CompanyCard; /** la sigue la persona */ mine?: boolean; onOpen: () => void; /** la que se ve en el detalle (escritorio) */ active?: boolean }) {
  return (
    <button type="button" onClick={onOpen} className={TILE_TRIGGER}>
      <Tile
        glyph={Building2Icon}
        eyebrow="Empresa"
        when={ago(c.lastReadAt) ? `Leída ${ago(c.lastReadAt)}` : null}
        meta={`Plataforma ${c.platform}`}
        active={active}
        title={c.name}
        detail={c.countries.map((x) => x.name).join(" · ") || "Sin ofertas activas"}
        datum={offersLabel(c.offers)}
        badges={[...(c.problem ? [problemMark] : []), ...(mine ? [mineMark("empresa")] : [])]}
      />
    </button>
  )
}

/** Lo que se sabe de una empresa y sus acciones (abrir su tablero, seguirla). Va dentro de la ventana en móvil y en el panel de detalle en escritorio. */
export function CompanyInfo({ company: c, followed, onFollow }: { company: CompanyCard; followed: boolean; onFollow: (c: CompanyCard, follow: boolean) => void }) {
  const rows = [
    ["Plataforma", c.platform],
    ["Ofertas activas", String(c.offers)],
    ["Nuevas en 48 h", String(c.new48)],
    ["Con salario", String(c.salary)],
    ["Última lectura", c.lastReadAt ? day(c.lastReadAt) : "Aún sin leer"],
    ["La seguimos desde", day(c.addedAt)],
    ["Cómo la hallamos", c.origin],
  ]
  async function toggle() {
    const res = await fetch(`/api/companies?id=${c.id}`, { method: followed ? "DELETE" : "PUT" }).catch(() => null)
    forgetShared("/api/companies")
    if (!res?.ok) return void toast.error("No pudimos guardar el cambio. Inténtalo de nuevo.")
    onFollow(c, !followed)
  }
  return (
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
        <Button variant={followed ? "ghost" : "default"} className="pointer-coarse:h-11" onClick={() => void toggle()}>
          {followed ? "Dejar de seguir" : "Seguir empresa"}
        </Button>
      </div>
    </>
  )
}

/** Escritorio: la ficha de la empresa en el panel de detalle. */
export function CompanyDetail(props: { company: CompanyCard; followed: boolean; onFollow: (c: CompanyCard, follow: boolean) => void }) {
  return (
    <div className="flex flex-col gap-6 p-4">
      <h2 className="text-lg font-medium">{props.company.name}</h2>
      <CompanyInfo {...props} />
    </div>
  )
}

/** Móvil y tableta: la ficha en una ventana. */
export function CompanyDialog({ company: c, followed, onClose, onFollow }: { company: CompanyCard | null; followed: boolean; onClose: () => void; onFollow: (c: CompanyCard, follow: boolean) => void }) {
  return (
    <Dialog open={!!c} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex flex-col gap-6">
        <DialogHeader>
          <DialogTitle>{c?.name}</DialogTitle>
        </DialogHeader>
        {c && <CompanyInfo company={c} followed={followed} onFollow={onFollow} />}
      </DialogContent>
    </Dialog>
  )
}
