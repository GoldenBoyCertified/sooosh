"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

/** La clave que el Atajo pide al instalarlo: se crea, se copia (solo se ve una vez) y se puede anular. */
export function ShortcutKey() {
  const [active, setActive] = useState(false)
  const [key, setKey] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch("/api/share-key")
      .then((r) => r.json())
      .then((d: { active?: boolean }) => setActive(!!d.active))
      .catch(() => {})
  }, [])

  const call = async (method: "POST" | "DELETE") => {
    setBusy(true)
    try {
      const res = await fetch("/api/share-key", { method })
      if (!res.ok) throw new Error()
      const d = (await res.json()) as { key?: string }
      setKey(d.key ?? "")
      setActive(!!d.key)
    } catch {
      toast.error("No se pudo actualizar la clave. Inténtalo de nuevo.")
    } finally {
      setBusy(false)
    }
  }

  const copy = () => void navigator.clipboard.writeText(key).then(() => toast.success("Clave copiada"), () => toast.error("Cópiala a mano."))

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Clave del Atajo</p>
      <p className="text-xs text-muted-foreground">Solo sirve para agregar ofertas. Se ve una única vez.</p>
      {key && <p className="rounded-lg bg-muted p-3 text-sm break-all select-all">{key}</p>}
      <div className="flex flex-wrap gap-2">
        {key ? (
          <Button className="pointer-coarse:h-11" onClick={copy}>Copiar clave</Button>
        ) : (
          <Button className="pointer-coarse:h-11" disabled={busy} onClick={() => void call("POST")}>
            {busy && <Spinner />}
            {active ? "Crear otra clave" : "Crear clave"}
          </Button>
        )}
        {active && (
          <Button variant="ghost" className="pointer-coarse:h-11" disabled={busy} onClick={() => void call("DELETE")}>
            Anular clave
          </Button>
        )}
      </div>
    </div>
  )
}
