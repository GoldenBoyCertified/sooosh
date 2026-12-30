"use client"

import { useState, type ComponentType } from "react"
import { CalendarClockIcon, ChevronDownIcon, CircleXIcon, HourglassIcon, SparklesIcon } from "@/components/icons"
import { SavedOfferTile, type SavedOffer } from "@/components/jobs/saved-offer"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { Badge } from "@/components/ui/badge"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { buildWeek, weekIsEmpty, type WeekItem } from "@/lib/week/summary"
import { cn } from "@/lib/utils"

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>

/** «hoy», «mañana», «en 3 días» / «hoy», «ayer», «hace 3 días»: el tiempo de cada oferta, dicho con palabras. */
const when = (d: number, past: boolean) => (d === 0 ? "hoy" : d === 1 ? (past ? "ayer" : "mañana") : `${past ? "hace" : "en"} ${d} días`)

type Section = { key: "soon" | "closed" | "fresh" | "stale"; icon: Icon; title: string; hint: string; items: WeekItem[]; open: boolean }

function Block({ s, byId, onPick }: { s: Section; byId: Map<string, SavedOffer>; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(s.open)
  const closed = s.key === "closed"
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="min-w-0" render={<section aria-label={s.title} />}>
      <CollapsibleTrigger className="flex min-h-14 w-full min-w-0 items-center gap-2 px-4 text-left">
        <s.icon className={cn("size-6 shrink-0", closed ? "text-destructive" : s.key === "soon" ? "text-primary" : "text-muted-foreground")} aria-hidden />
        <span className="flex min-w-0 flex-col">
          <span className="flex min-w-0 items-center gap-2">
            <span className={cn("truncate text-xl font-medium", closed && "text-destructive")}>{s.title}</span>
            <Badge variant="secondary" className="shrink-0">{s.items.length}</Badge>
          </span>
          <span className="truncate text-sm text-muted-foreground">{s.hint}</span>
        </span>
        <ChevronDownIcon aria-hidden className={cn("ml-auto size-5 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")} />
        <span className="sr-only">{open ? "Plegar" : "Desplegar"}</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="flex flex-col px-4">
          {s.items.map((i) => {
            const o = byId.get(i.id)
            if (!o) return null
            return (
              <li key={i.id} className="min-w-0">
                <SavedOfferTile o={o} onSelect={onPick} dim={closed} danger={closed} whenText={closed ? `Cerró ${when(i.days, true)}` : s.key === "soon" ? `Cierra ${when(i.days, false)}` : undefined} />
              </li>
            )
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  )
}

/**
 * «Tu semana» (Guardados). En la lista es UNA tarjeta de oferta con el resumen; al tocarla se abre un drawer con las secciones (cierran pronto, ya cerraron, guardadas esta semana, guardadas hace
 * tiempo), cada una plegable y con las MISMAS tarjetas de oferta de la lista. Las cerradas: título en rojo, tarjeta opaca y «Cerró hace N días». Solo aparece si hay algo que decir.
 */
export function WeekCard({ offers, onSelect }: { offers: SavedOffer[]; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const w = buildWeek(offers)
  if (weekIsEmpty(w)) return null
  const byId = new Map(offers.map((o) => [o.id, o]))
  const sections: Section[] = [
    { key: "soon" as const, icon: CalendarClockIcon, title: "Cierran pronto", hint: "Vencen en los próximos 7 días.", items: w.closingSoon, open: true },
    { key: "closed" as const, icon: CircleXIcon, title: "Ya cerraron", hint: "Ya no reciben postulaciones.", items: w.closedRecently, open: false },
    { key: "fresh" as const, icon: SparklesIcon, title: "Guardadas", hint: "Las que sumaste en los últimos 7 días.", items: w.fresh, open: false },
    { key: "stale" as const, icon: HourglassIcon, title: "Guardadas hace tiempo", hint: "Más de 3 semanas sin moverlas.", items: w.stale, open: false },
  ].filter((s) => s.items.length > 0)
  const pick = (id: string) => {
    setOpen(false)
    onSelect(id)
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={TILE_TRIGGER} aria-label="Abrir Tu semana">
        <Tile
          title="Tu semana"
          summary="Lo que cierra pronto, lo que ya cerró y lo que llevas tiempo sin mirar en tus ofertas guardadas."
          highlights={w.closingSoon.length ? [`${w.closingSoon.length} ${w.closingSoon.length === 1 ? "cierra pronto" : "cierran pronto"}`] : []}
          chips={[
            w.closedRecently.length ? `${w.closedRecently.length} ${w.closedRecently.length === 1 ? "cerró" : "cerraron"}` : "",
            w.fresh.length ? `${w.fresh.length} ${w.fresh.length === 1 ? "nueva" : "nuevas"}` : "",
            w.stale.length ? `${w.stale.length} de hace tiempo` : "",
          ].filter(Boolean)}
        />
      </button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="bg-background!">
          <div aria-hidden className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
          <div className="flex min-h-0 flex-1 flex-col gap-2 no-scrollbar overflow-y-auto overflow-x-hidden pt-4 pb-6">
            <header className="flex flex-col gap-1 px-4 pb-2">
              <DrawerTitle className="text-xl font-medium">Tu semana</DrawerTitle>
              <DrawerDescription>Lo que cambió en tus ofertas guardadas.</DrawerDescription>
            </header>
            {sections.map((s) => (
              <Block key={s.key} s={s} byId={byId} onPick={pick} />
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
