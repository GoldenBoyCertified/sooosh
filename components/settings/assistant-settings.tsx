"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const URL_MCP = "https://sooosh.vercel.app/api/mcp"

/** Conectar un asistente de IA (Claude, ChatGPT…) a Sooosh por MCP: la clave se ve una sola vez y se puede anular. */
export function AssistantSettings() {
  const [status, setStatus] = useState<{ active: boolean; lastUsedAt: string | null } | null>(null)
  const [key, setKey] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch("/api/api-key")
      .then((r) => r.json())
      .then((d: { active?: boolean; lastUsedAt?: string | null }) => setStatus({ active: !!d.active, lastUsedAt: d.lastUsedAt ?? null }))
      .catch(() => {})
  }, [])

  const call = async (method: "POST" | "DELETE") => {
    setBusy(true)
    try {
      const res = await fetch("/api/api-key", { method })
      if (!res.ok) throw new Error()
      const d = (await res.json()) as { key?: string }
      setKey(d.key ?? "")
      setStatus({ active: !!d.key, lastUsedAt: null })
    } catch {
      toast.error("No se pudo actualizar la clave. Inténtalo de nuevo.")
    } finally {
      setBusy(false)
    }
  }
  const copy = (value: string, what: string) => void navigator.clipboard.writeText(value).then(() => toast.success(`${what} copiado`), () => toast.error("Cópialo a mano."))
  const command = `claude mcp add --transport http sooosh ${URL_MCP} --header "Authorization: Bearer ${key || "TU_CLAVE"}"`

  return (
    <>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">1. Tu clave</p>
        <p className="text-xs text-muted-foreground">Permite buscar ofertas, leer tus guardadas y guardar enlaces. No borra nada. Se ve una única vez.</p>
        {key && <p className="rounded-lg bg-muted p-3 text-sm break-all select-all">{key}</p>}
        {status?.active && !key && <p className="text-xs text-muted-foreground">{status.lastUsedAt ? "Clave activa; ya se usó." : "Clave activa; aún sin usar."}</p>}
        <div className="flex flex-wrap gap-2">
          {key ? (
            <Button className="pointer-coarse:h-11" onClick={() => copy(key, "Clave")}>Copiar clave</Button>
          ) : (
            <Button className="pointer-coarse:h-11" disabled={busy} onClick={() => void call("POST")}>
              {busy && <Spinner />}
              {status?.active ? "Crear otra clave" : "Crear clave"}
            </Button>
          )}
          {status?.active && (
            <Button variant="ghost" className="pointer-coarse:h-11" disabled={busy} onClick={() => void call("DELETE")}>
              Anular clave
            </Button>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">2. Conéctala</p>
        <p className="text-xs text-muted-foreground">En Claude Code, pega este comando. En otros asistentes, usa la dirección y la cabecera Authorization.</p>
        <p className="rounded-lg bg-muted p-3 text-xs break-all select-all">{command}</p>
        <Button variant="secondary" className="w-fit pointer-coarse:h-11" onClick={() => copy(command, "Comando")}>
          Copiar comando
        </Button>
      </div>
    </>
  )
}
