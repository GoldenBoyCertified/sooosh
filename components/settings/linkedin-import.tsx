"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { BATCH_MAX } from "@/lib/linkedin/urls"
import { IMPORT_MAX, linksFromArchive } from "@/lib/linkedin/archive"

type Phase = { kind: "idle" } | { kind: "ready"; links: string[] } | { kind: "running"; total: number; done: number; saved: number }

/**
 * Importar lo guardado en LinkedIn: la persona pide su archivo oficial («Obtener una copia de tus datos»), lo descomprime y elige los .csv de ofertas/publicaciones guardadas.
 * Los archivos se leen aquí, en el navegador: al servidor solo viajan los enlaces de LinkedIn, de a pocos.
 */
export function LinkedinImport() {
  const input = useRef<HTMLInputElement>(null)
  const stop = useRef(false)
  const [phase, setPhase] = useState<Phase>({ kind: "idle" })

  const pick = async (files: FileList | null) => {
    if (!files?.length) return
    const texts = await Promise.all([...files].slice(0, 10).map((f) => (f.size < 20_000_000 ? f.text() : Promise.resolve(""))))
    const links = linksFromArchive(texts.join("\n"))
    if (!links.length) {
      toast.error("No encontré enlaces de LinkedIn en esos archivos. Elige los .csv de ofertas o publicaciones guardadas.")
      setPhase({ kind: "idle" })
    } else setPhase({ kind: "ready", links })
    if (input.current) input.current.value = ""
  }

  const run = async (links: string[]) => {
    stop.current = false
    let done = 0
    let saved = 0
    setPhase({ kind: "running", total: links.length, done, saved })
    for (let i = 0; i < links.length && !stop.current; i += BATCH_MAX) {
      const batch = links.slice(i, i + BATCH_MAX)
      try {
        const r = await fetch("/api/linkedin-import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ urls: batch }) })
        if (!r.ok) throw new Error()
        const d = (await r.json()) as { saved: string[]; done: string[] }
        saved += d.saved.length
      } catch {
        toast.error("Se cortó la importación. Puedes volver a elegir el archivo: lo ya guardado no se repite.")
        break
      }
      done += batch.length
      setPhase({ kind: "running", total: links.length, done, saved })
    }
    toast.success(saved ? `Importadas ${saved} ${saved === 1 ? "oferta" : "ofertas"}. Mira Guardados.` : "No había nada nuevo que importar.")
    setPhase({ kind: "idle" })
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Importar lo que ya guardaste en LinkedIn</p>
      <p className="text-xs text-muted-foreground">En LinkedIn: Configuración → Privacidad de datos → «Obtener una copia de tus datos». Descomprime el archivo que te llega y elige aquí los .csv de ofertas o publicaciones guardadas.</p>
      <input ref={input} type="file" accept=".csv,.txt,text/csv,text/plain" multiple className="sr-only" aria-label="Archivos de LinkedIn" onChange={(e) => void pick(e.target.files)} />
      {phase.kind === "idle" && (
        <Button variant="secondary" className="w-fit pointer-coarse:h-11" onClick={() => input.current?.click()}>
          Elegir archivos
        </Button>
      )}
      {phase.kind === "ready" && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm">
            {phase.links.length >= IMPORT_MAX ? `${IMPORT_MAX} enlaces (el máximo por vez)` : `${phase.links.length} ${phase.links.length === 1 ? "enlace" : "enlaces"}`} de LinkedIn.
          </p>
          <Button className="pointer-coarse:h-11" onClick={() => void run(phase.links)}>
            Importar
          </Button>
          <Button variant="ghost" className="pointer-coarse:h-11" onClick={() => setPhase({ kind: "idle" })}>
            Cancelar
          </Button>
        </div>
      )}
      {phase.kind === "running" && (
        <div className="flex flex-col gap-2" role="status">
          <Progress value={Math.round((phase.done / phase.total) * 100)} aria-label="Avance de la importación" />
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner />
            Leyendo {phase.done} de {phase.total} · {phase.saved} guardadas. Deja esta pantalla abierta.
          </p>
          <Button variant="ghost" className="w-fit pointer-coarse:h-11" onClick={() => (stop.current = true)}>
            Parar
          </Button>
        </div>
      )}
    </div>
  )
}
