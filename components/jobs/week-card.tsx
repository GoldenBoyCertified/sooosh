"use client"

import Link from "next/link"
import { CalendarClockIcon, CircleXIcon, HourglassIcon } from "@/components/icons"
import type { ComponentType } from "react"
import { buildWeek, weekIsEmpty, type WeekItem, type WeekOffer } from "@/lib/week/summary"

const when = (d: number, past: boolean) => (d === 0 ? (past ? "hoy" : "hoy") : `${past ? "hace" : "en"} ${d} ${d === 1 ? "día" : "días"}`)

function Group({ icon: Icon, title, items, past, onSelect }: { icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>; title: string; items: WeekItem[]; past: boolean; onSelect?: (id: string) => void }) {
  if (!items.length) return null
  const shown = items.slice(0, 3)
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 truncate">{title}</span>
      </h3>
      <ul className="flex flex-col gap-1">
        {shown.map((i) => {
          const body = (
            <>
              <span className="min-w-0 flex-1 truncate">{i.title}{i.company ? ` · ${i.company}` : ""}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{when(i.days, past)}</span>
            </>
          )
          const cls = "flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2 text-left text-sm hover:bg-background/60"
          return (
            <li key={i.id} className="min-w-0">
              {onSelect ? (
                <button type="button" className={cls} onClick={() => onSelect(i.id)}>{body}</button>
              ) : (
                <Link href={`/mis-ofertas/${i.id}`} className={cls}>{body}</Link>
              )}
            </li>
          )
        })}
      </ul>
      {items.length > shown.length && <p className="px-2 text-xs text-muted-foreground">y {items.length - shown.length} más</p>}
    </section>
  )
}

/** «Tu semana» (Guardados): qué cierra pronto, qué cerró y qué lleva tiempo guardado sin decidirse. Solo aparece si hay algo que decir. */
export function WeekCard({ offers, onSelect }: { offers: WeekOffer[]; onSelect?: (id: string) => void }) {
  const w = buildWeek(offers)
  if (weekIsEmpty(w)) return null
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-muted p-4" aria-label="Tu semana">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-medium">Tu semana</h2>
        <p className="text-xs text-muted-foreground">{w.savedThisWeek > 0 ? `Guardaste ${w.savedThisWeek} ${w.savedThisWeek === 1 ? "oferta" : "ofertas"} esta semana.` : "Lo que cambió en tus guardadas."}</p>
      </div>
      <Group icon={CalendarClockIcon} title="Cierran pronto" items={w.closingSoon} past={false} onSelect={onSelect} />
      <Group icon={CircleXIcon} title="Cerraron esta semana" items={w.closedRecently} past onSelect={onSelect} />
      <Group icon={HourglassIcon} title="Llevan tiempo guardadas" items={w.stale} past onSelect={onSelect} />
    </section>
  )
}
