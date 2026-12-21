"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

/** El Atajo «Guardar en Sooosh»: la clave que pide al instalarlo (se ve una sola vez, se puede anular) y el archivo. */
export function ShortcutSettings() {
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
    <>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">1. Tu clave</p>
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
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">2. El Atajo</p>
        <p className="text-xs text-muted-foreground">Ábrelo, pulsa «Añadir atajo» y pega la clave.</p>
        <p className="text-xs text-muted-foreground">En Atajos, activa «Permitir ejecutar scripts».</p>
        <a href="/Guardar%20en%20Sooosh.shortcut" download className={buttonVariants({ variant: "secondary", className: "w-fit pointer-coarse:h-11" })}>
          <span className="truncate">Descargar el Atajo</span>
        </a>
      </div>
    </>
  )
}
