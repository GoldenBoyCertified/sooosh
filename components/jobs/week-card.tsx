"use client"

import { useState, useSyncExternalStore } from "react"
import { CalendarClockIcon, ChevronDownIcon, CircleXIcon, HourglassIcon } from "@/components/icons"
import type { ComponentType } from "react"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Button } from "@/components/ui/button"
import { buildWeek, weekIsEmpty, type WeekItem, type WeekOffer } from "@/lib/week/summary"
import { cn } from "@/lib/utils"

const OPEN_KEY = "sooosh:tu-semana-abierta"
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb)
  window.addEventListener("sooosh:tu-semana", cb)
  return () => (window.removeEventListener("storage", cb), window.removeEventListener("sooosh:tu-semana", cb))
}
/** Abierta por defecto; la preferencia de plegarla se recuerda en este navegador. */
function useWeekOpen(): [boolean, (open: boolean) => void] {
  const open = useSyncExternalStore(subscribe, () => localStorage.getItem(OPEN_KEY) !== "0", () => true)
  return [open, (v) => (localStorage.setItem(OPEN_KEY, v ? "1" : "0"), window.dispatchEvent(new Event("sooosh:tu-semana")))]
}

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>
type Tone = "soon" | "closed" | "stale"
const TONE: Record<Tone, { chip: string; day: string }> = {
  soon: { chip: "bg-primary/15 text-primary", day: "bg-primary/15 text-primary" },
  closed: { chip: "bg-destructive/15 text-destructive", day: "bg-destructive/15 text-destructive" },
  stale: { chip: "bg-background text-muted-foreground", day: "bg-background text-muted-foreground" },
}

/** «hoy», «1 d», «5 d»: la columna de tiempo de cada fila (cabe en un ancho fijo). */
const dayLabel = (d: number) => (d === 0 ? "hoy" : `${d} d`)
const dayWords = (d: number, past: boolean) => (d === 0 ? "hoy" : `${past ? "hace" : "en"} ${d} ${d === 1 ? "día" : "días"}`)

function Group({ icon: Icon, tone, title, items, past, onSelect }: { icon: Icon; tone: Tone; title: string; items: WeekItem[]; past: boolean; onSelect: (id: string) => void }) {
  const [all, setAll] = useState(false)
  if (!items.length) return null
  const shown = all ? items : items.slice(0, 3)
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 truncate">{title}</span>
      </h3>
      <ul className="flex flex-col gap-1">
        {shown.map((i) => (
          <li key={i.id} className="min-w-0">
            <button type="button" className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg bg-background/50 px-2 text-left text-sm hover:bg-background" onClick={() => onSelect(i.id)}>
              <span className={cn("w-12 shrink-0 rounded-md py-1 text-center text-xs font-medium", TONE[tone].day)} aria-label={dayWords(i.days, past)}>
                {dayLabel(i.days)}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">{i.title}</span>
                {i.company && <span className="truncate text-xs text-muted-foreground">{i.company}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {items.length > 3 && (
        <Button variant="ghost" size="sm" className="self-start text-muted-foreground" onClick={() => setAll(!all)}>
          {all ? "Ver menos" : `Ver ${items.length - 3} más`}
        </Button>
      )}
    </section>
  )
}

/**
 * «Tu semana» (Guardados): qué cierra pronto, qué cerró y qué lleva tiempo guardado sin decidirse. Se pliega (la preferencia se recuerda); plegada deja a la vista tres cifras con lo que
 * hay que mirar. Solo aparece si hay algo que decir.
 */
export function WeekCard({ offers, onSelect }: { offers: WeekOffer[]; onSelect: (id: string) => void }) {
  const w = buildWeek(offers)
  const [open, setOpen] = useWeekOpen()
  if (weekIsEmpty(w)) return null
  const stats: { tone: Tone; n: number; label: string }[] = [
    { tone: "soon", n: w.closingSoon.length, label: w.closingSoon.length === 1 ? "cierra pronto" : "cierran pronto" },
    { tone: "closed", n: w.closedRecently.length, label: w.closedRecently.length === 1 ? "cerró" : "cerraron" },
    { tone: "stale", n: w.stale.length, label: w.stale.length === 1 ? "sin decidir" : "sin decidir" },
  ]
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-2xl bg-muted" render={<section aria-label="Tu semana" />}>
      <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl p-4 text-left">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-base font-medium">Tu semana</span>
          <span className="truncate text-xs text-muted-foreground">{w.savedThisWeek > 0 ? `Guardaste ${w.savedThisWeek} ${w.savedThisWeek === 1 ? "oferta" : "ofertas"} esta semana.` : "Lo que cambió en tus guardadas."}</span>
        </span>
        <ChevronDownIcon aria-hidden className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")} />
        <span className="sr-only">{open ? "Plegar" : "Desplegar"}</span>
      </CollapsibleTrigger>
      <ul className="flex flex-wrap gap-2 px-4 pb-4" aria-label="Resumen">
        {stats.filter((s) => s.n > 0).map((s) => (
          <li key={s.tone} className={cn("flex items-center gap-2 rounded-full px-3 py-1 text-xs", TONE[s.tone].chip)}>
            <span className="text-sm font-medium">{s.n}</span>
            <span>{s.label}</span>
          </li>
        ))}
      </ul>
      <CollapsibleContent>
        <div className="flex flex-col gap-6 px-4 pb-4">
          <Group icon={CalendarClockIcon} tone="soon" title="Cierran pronto" items={w.closingSoon} past={false} onSelect={onSelect} />
          <Group icon={CircleXIcon} tone="closed" title="Cerraron esta semana" items={w.closedRecently} past onSelect={onSelect} />
          <Group icon={HourglassIcon} tone="stale" title="Llevan tiempo guardadas" items={w.stale} past onSelect={onSelect} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
