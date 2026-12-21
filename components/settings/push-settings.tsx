"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))

/** Las notificaciones propias de Sooosh en ESTE dispositivo. En iPhone solo existen si Sooosh está en la pantalla de inicio. */
export function PushSettings() {
  const [state, setState] = useState<"cargando" | "no" | "apagadas" | "activas">("cargando")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("no")
      const reg = await navigator.serviceWorker.getRegistration()
      setState((await reg?.pushManager.getSubscription()) ? "activas" : "apagadas")
    })().catch(() => setState("no"))
  }, [])

  const toggle = async () => {
    setBusy(true)
    try {
      if (state === "activas") {
        const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
        if (sub) {
          await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) })
          await sub.unsubscribe()
        }
        return setState("apagadas")
      }
      // El permiso se pide primero: Safari exige que salga directamente del clic.
      if ((await Notification.requestPermission()) !== "granted") return void toast.error("No diste permiso para las notificaciones.")
      await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      const reg = await navigator.serviceWorker.ready
      const { publicKey } = (await (await fetch("/api/push")).json()) as { publicKey: string }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) })
      const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) })
      if (!res.ok) throw new Error()
      setState("activas")
    } catch {
      toast.error("No se pudieron cambiar las notificaciones.")
    } finally {
      setBusy(false)
    }
  }

  if (state === "no") return <p className="text-sm text-muted-foreground">En iPhone, añade Sooosh a la pantalla de inicio y actívalas desde ahí.</p>
  return (
    <Button className="w-fit pointer-coarse:h-11" variant={state === "activas" ? "ghost" : "default"} disabled={busy || state === "cargando"} onClick={() => void toggle()}>
      {busy && <Spinner />}
      {state === "activas" ? "Desactivar aquí" : "Activar notificaciones"}
    </Button>
  )
}
