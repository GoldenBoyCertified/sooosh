"use client"

import { useState, type ComponentType } from "react"
import { CalendarClockIcon, ChevronRightIcon, CircleXIcon, HourglassIcon, SparklesIcon } from "@/components/icons"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item"
import { buildWeek, weekIsEmpty, type WeekItem, type WeekOffer } from "@/lib/week/summary"
import { cn } from "@/lib/utils"

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>

/** «hoy», «mañana», «en 3 días» / «hoy», «ayer», «hace 3 días»: el tiempo de cada fila, dicho con palabras. */
const when = (d: number, past: boolean) => (d === 0 ? "hoy" : d === 1 ? (past ? "ayer" : "mañana") : `${past ? "hace" : "en"} ${d} días`)

type Section = { key: string; icon: Icon; title: string; hint: string; items: WeekItem[]; past: boolean; accent?: string }

function Block({ s, onPick }: { s: Section; onPick: (id: string) => void }) {
  return (
    <section className="flex flex-col gap-2" aria-label={s.title}>
      <header className="flex flex-col gap-1 px-4">
        <h3 className="flex min-w-0 items-center gap-2 text-xl font-medium">
          <s.icon className={cn("size-6 shrink-0", s.accent ?? "text-muted-foreground")} aria-hidden />
          <span className="min-w-0 truncate">{s.title}</span>
          <span className="ml-auto shrink-0 text-muted-foreground">{s.items.length}</span>
        </h3>
        <p className="text-sm text-muted-foreground">{s.hint}</p>
      </header>
      <ul className="flex flex-col">
        {s.items.map((i) => (
          <li key={i.id} className="min-w-0">
            <Item render={<button type="button" onClick={() => onPick(i.id)} />} className="min-h-16 min-w-0 flex-nowrap gap-2 px-4 text-left hover:bg-muted">
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full text-base">
                  <span className="truncate">{i.title}</span>
                </ItemTitle>
                {i.company && <ItemDescription className="truncate">{i.company}</ItemDescription>}
              </ItemContent>
              <ItemActions>
                <span className={cn("text-sm", s.accent ?? "text-muted-foreground")}>{when(i.days, s.past)}</span>
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * «Tu semana» (Guardados). En la lista es UNA fila con el resumen en una frase; al tocarla se abre un drawer con todo: lo que cierra pronto, lo que cerró, lo que guardaste esta semana
 * y lo que lleva más de 3 semanas guardado. Solo aparece si hay algo que decir. Sin cajas dentro de cajas: títulos grandes y filas planas.
 */
export function WeekCard({ offers, onSelect }: { offers: WeekOffer[]; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const w = buildWeek(offers)
  if (weekIsEmpty(w)) return null
  const sections: Section[] = [
    { key: "soon", icon: CalendarClockIcon, title: "Cierran pronto", hint: "Vencen en los próximos 7 días. Postula antes.", items: w.closingSoon, past: false, accent: "text-primary" },
    { key: "closed", icon: CircleXIcon, title: "Ya cerraron", hint: "Cerraron esta semana. Ya no reciben postulaciones.", items: w.closedRecently, past: true },
    { key: "fresh", icon: SparklesIcon, title: "Guardadas esta semana", hint: "Las que sumaste en los últimos 7 días.", items: w.fresh, past: true },
    { key: "stale", icon: HourglassIcon, title: "Guardadas hace tiempo", hint: "Llevan más de 3 semanas sin que las muevas ni postules.", items: w.stale, past: true },
  ].filter((s) => s.items.length > 0)
  const summary = [
    w.closingSoon.length && `${w.closingSoon.length} ${w.closingSoon.length === 1 ? "cierra pronto" : "cierran pronto"}`,
    w.closedRecently.length && `${w.closedRecently.length} ${w.closedRecently.length === 1 ? "cerró" : "cerraron"}`,
    w.fresh.length && `${w.fresh.length} ${w.fresh.length === 1 ? "nueva" : "nuevas"}`,
    w.stale.length && `${w.stale.length} de hace tiempo`,
  ].filter(Boolean).join(" · ")
  const pick = (id: string) => {
    setOpen(false)
    onSelect(id)
  }
  return (
    <>
      <Item render={<button type="button" onClick={() => setOpen(true)} />} variant="outline" className="min-h-16 min-w-0 flex-nowrap gap-2 rounded-2xl px-4 text-left" aria-label="Abrir Tu semana">
        <ItemContent className="min-w-0">
          <ItemTitle className="text-base">Tu semana</ItemTitle>
          <ItemDescription className="truncate">{summary}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <ChevronRightIcon className="size-5 text-muted-foreground" aria-hidden />
        </ItemActions>
      </Item>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="bg-background!">
          <div aria-hidden className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden pt-4 pb-6">
            <header className="flex flex-col gap-1 px-4">
              <DrawerTitle className="text-xl font-medium">Tu semana</DrawerTitle>
              <DrawerDescription>Lo que cambió en tus ofertas guardadas.</DrawerDescription>
            </header>
            {sections.map((s) => (
              <Block key={s.key} s={s} onPick={pick} />
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  )
}
