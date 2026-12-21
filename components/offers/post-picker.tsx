"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Spinner } from "@/components/ui/spinner"
import type { PostItem } from "@/lib/offer/post"

/** Pausa entre ofertas: LinkedIn responde «demasiadas peticiones» si se leen seguidas. */
const PAUSE_MS = 3000
const RETRY_MS = 8000
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

type Status = "leyendo" | "Guardada" | "Ya la tenías" | "Guardada solo con lo de la publicación" | "No se pudo guardar"

async function send(body: object): Promise<Status> {
  const res = await fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as { kind?: string; created?: boolean; partial?: boolean }
  if (!res.ok || data.kind !== "offer") throw new Error("no leída")
  return data.partial ? "Guardada solo con lo de la publicación" : data.created ? "Guardada" : "Ya la tenías"
}

/** Las ofertas de una publicación que enlaza varias: la persona elige y se guardan una por una. Las de su sector vienen marcadas. */
export function PostPicker({ items, onSaved }: { items: PostItem[]; onSaved?: () => void }) {
  const [picked, setPicked] = useState(() => new Set(items.filter((i) => i.tech).map((i) => i.url)))
  const [status, setStatus] = useState<Record<string, Status>>({})
  const [busy, setBusy] = useState(false)
  const pending = items.filter((i) => picked.has(i.url) && (!status[i.url] || status[i.url] === "No se pudo guardar"))

  const save = async () => {
    setBusy(true)
    for (const [n, item] of pending.entries()) {
      if (n) await wait(PAUSE_MS)
      const mark = (s: Status) => setStatus((all) => ({ ...all, [item.url]: s }))
      mark("leyendo")
      try {
        mark(await send({ url: item.url }))
      } catch {
        await wait(RETRY_MS)
        await send({ url: item.url, fallback: { title: item.title, text: item.text } }).then(mark, () => mark("No se pudo guardar"))
      }
    }
    setBusy(false)
    onSaved?.()
  }

  const toggle = (url: string, on: boolean) =>
    setPicked((all) => {
      const next = new Set(all)
      if (on) next.add(url)
      else next.delete(url)
      return next
    })

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">La publicación trae {items.length} ofertas. Marcamos las de tu sector.</p>
      <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto">
        {items.map((item) => (
          <li key={item.url}>
            <label className="flex min-h-11 items-center gap-3">
              <Checkbox checked={picked.has(item.url)} disabled={busy} onCheckedChange={(on) => toggle(item.url, on === true)} />
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-sm break-words">{item.title}</span>
                {status[item.url] && status[item.url] !== "leyendo" && <span className="text-xs text-muted-foreground">{status[item.url]}</span>}
              </span>
              {status[item.url] === "leyendo" && <Spinner className="ml-auto" />}
            </label>
          </li>
        ))}
      </ul>
      <Button className="w-fit self-center pointer-coarse:h-11" disabled={busy || !pending.length} onClick={() => void save()}>
        {busy && <Spinner />}
        {busy ? "Guardando" : pending.length === 1 ? "Guardar 1 oferta" : `Guardar ${pending.length} ofertas`}
      </Button>
    </div>
  )
}
