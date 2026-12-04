"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { proposeRewritesClient } from "@/lib/ats/client"

type Rewrite = { before: string; after: string }

/**
 * «Redacción con IA local»: la IA propone escribir con un verbo de acción las viñetas que abren con «Responsable de…» y similares. Solo ve esa viñeta (nunca el CV entero) y un verificador descarta
 * lo que traiga cifras o palabras que no estaban. Todas arrancan SIN aplicar: la persona acepta cada una.
 */
export function RewritesList({ cv, accepted, onChange }: { cv: Parameters<typeof proposeRewritesClient>[0]; accepted: Rewrite[]; onChange: (next: Rewrite[]) => void }) {
  const [items, setItems] = useState<Rewrite[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function propose() {
    setBusy(true)
    setError("")
    try {
      setItems(await proposeRewritesClient(cv))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (items === null)
    return (
      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" className="self-start" disabled={busy} onClick={() => void propose()}>
          {busy ? "Pensando…" : "Proponer mejoras de redacción"}
        </Button>
        {error && <p className="text-xs text-muted-foreground" role="alert">{error}</p>}
      </div>
    )
  if (!items.length) return <p className="text-xs text-muted-foreground">No hay viñetas que mejorar, o la IA local no respondió.</p>
  return (
    <ul className="flex flex-col gap-6">
      {items.map((r) => {
        const on = accepted.some((a) => a.before === r.before)
        return (
          <li key={r.before} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm">Empezar con un verbo de acción</span>
              <Switch checked={on} onCheckedChange={(v) => onChange(v ? [...accepted, r] : accepted.filter((a) => a.before !== r.before))} aria-label={`${on ? "Rechazar" : "Aceptar"} la nueva redacción`} />
            </div>
            <div className="flex flex-col gap-1 rounded-lg bg-muted/40 p-2 text-xs">
              <span className="break-words text-muted-foreground line-through">{r.before}</span>
              <span className="break-words">{r.after}</span>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
