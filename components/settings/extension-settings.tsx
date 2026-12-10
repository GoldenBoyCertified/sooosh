"use client"

import { useCallback, useEffect, useState } from "react"
import { PlugIcon, UnplugIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { salaryForExtension, parseAccountSalary } from "@/lib/extension/salary"
import { connectExtension, disconnectExtension, EXTENSION_CHANGED, extensionStatus, sendExtensionPrefs, type ExtensionStatus } from "@/lib/extension/bridge-client"
import type { ExtensionPrefs } from "@/lib/extension/prefs"
import { getResume } from "@/lib/profile/resume-store"
import type { CV } from "@/lib/schemas/cv"

/** El perfil de «Your resume» para entregarlo a la extensión: el de la cuenta; si no hay, el de este navegador. */
async function loadResume(): Promise<CV | null> {
  try {
    const r = await fetch("/api/resume", { cache: "no-store" })
    if (r.ok) {
      const j = (await r.json()) as { account: { cv: CV } | null }
      if (j.account?.cv) return j.account.cv
    }
  } catch {}
  return getResume()?.cv ?? null
}

/** Ajustes de la extensión de formularios (Fase 4a): conectar o desconectar el perfil y los dos interruptores. Todo viaja por el puente de la app; la extensión nunca lee la cuenta. */
export function ExtensionSettings({ initial }: { initial: ExtensionPrefs }) {
  const [prefs, setPrefs] = useState(initial)
  const [status, setStatus] = useState<ExtensionStatus | null | "loading">("loading")
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => setStatus(await extensionStatus()), [])
  useEffect(() => {
    let alive = true
    void extensionStatus().then((st) => alive && setStatus(st))
    const again = () => void extensionStatus().then((st) => alive && setStatus(st))
    window.addEventListener(EXTENSION_CHANGED, again)
    return () => {
      alive = false
      window.removeEventListener(EXTENSION_CHANGED, again)
    }
  }, [])

  const info = typeof status === "object" && status ? status : null
  const connected = info?.connected === true

  async function connect() {
    setBusy(true)
    const cv = await loadResume()
    if (!cv) {
      setBusy(false)
      toast.error("Primero completa «Your resume»: de ahí salen los datos.")
      return
    }
    // La expectativa salarial viaja SOLO si la persona la definió y activó que el widget la llene; se lee fresca de la cuenta.
    let salaryFailed = false
    const salary = await fetch("/api/extension/salary", { cache: "no-store" })
      .then((x) => {
        if (!x.ok) throw new Error("salario")
        return x.json()
      })
      .then((j) => salaryForExtension(parseAccountSalary(j?.account)))
      .catch(() => {
        salaryFailed = true // no es lo mismo «no la definió» que «no pude leerla»: si falla, se avisa en vez de conectar sin ella en silencio
        return null
      })
    const r = await connectExtension(cv, prefs, salary)
    setBusy(false)
    if (!r) toast.error("No detecto la extensión. Instálala y recarga esta página.")
    else if (!r.ok) toast.error(r.error ?? "No se pudo conectar.")
    else if (r.source === "original") toast.success("Extensión conectada, con el CV que subiste")
    else if (r.source === "perfil") toast.success("Extensión conectada. Tu CV subido ya venció: se usará el PDF de tu perfil")
    else toast.warning("Extensión conectada, pero no hay un CV para adjuntar: sube tu CV y vuelve a pulsar «Conectar»")
    if (r?.ok && salaryFailed) toast.warning("No pude leer tu expectativa salarial: no viajó. Vuelve a pulsar «Conectar».")
    await refresh()
  }

  async function disconnect() {
    setBusy(true)
    const r = await disconnectExtension()
    setBusy(false)
    if (!r) toast.error("No detecto la extensión.")
    else toast.success("Desconectada: se borró lo que tenía guardado")
    await refresh()
  }

  async function change(next: ExtensionPrefs) {
    const before = prefs
    setPrefs(next)
    const res = await fetch("/api/extension", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }).catch(() => null)
    if (!res?.ok) {
      setPrefs(before)
      toast.error("No pudimos guardarlo. Inténtalo de nuevo.")
      return
    }
    if (connected) await sendExtensionPrefs(next) // si ya está conectada, se reenvía solo esto
  }

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-medium">{status === "loading" ? "Buscando la extensión…" : status === null ? "No detecto la extensión" : connected ? "Conectada" : "Sin conectar"}</p>
          <p className="text-xs text-muted-foreground">
            {status === null ? "Instálala en Chrome o Safari y recarga." : connected ? `${info?.campos ?? 0} datos copiados · ${info?.salary ? "con" : "sin"} expectativa salarial · ${info?.cv ? "con" : "sin"} CV.` : "Aún no tiene tus datos."}
          </p>
        </div>
        {connected ? (
          <Button variant="outline" disabled={busy} onClick={disconnect}>
            {busy ? <Spinner /> : <UnplugIcon aria-hidden />}
            Desconectar y borrar
          </Button>
        ) : (
          <Button disabled={busy || status === "loading" || status === null} onClick={connect}>
            {busy ? <Spinner /> : <PlugIcon aria-hidden />}
            Conectar
          </Button>
        )}
      </div>
      <Field orientation="horizontal" className="items-start justify-between gap-4">
        <FieldContent>
          <FieldLabel htmlFor="ext-auto-accept">Aceptar solo las casillas de aceptación</FieldLabel>
          <FieldDescription className="text-xs">Si no, las aceptas tú una a una en el widget.</FieldDescription>
        </FieldContent>
        <Switch id="ext-auto-accept" checked={prefs.autoAccept} onCheckedChange={(v) => void change({ ...prefs, autoAccept: v })} />
      </Field>
      <Field orientation="horizontal" className="items-start justify-between gap-4">
        <FieldContent>
          <FieldLabel htmlFor="ext-show-send">Mostrar el botón Enviar en el widget</FieldLabel>
          <FieldDescription className="text-xs">Siempre pide tu confirmación; nunca envía solo.</FieldDescription>
        </FieldContent>
        <Switch id="ext-show-send" checked={prefs.showSend} onCheckedChange={(v) => void change({ ...prefs, showSend: v })} />
      </Field>
    </>
  )
}
