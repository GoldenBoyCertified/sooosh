"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { designPreviewClient, type DesignPreview } from "@/lib/ats/client"
import { useAtsDesign } from "@/lib/ats/design-store"
import { useSearchProfile } from "@/lib/profile/search-profile"

/**
 * Vista previa del diseño (1-dic-2026): el PDF REAL que genera la app con el diseño elegido, dibujado en pantalla con PDF.js en vectorial a la máxima resolución (el doble de la de la pantalla como mínimo), de modo que
 * lo que ves es lo que se descarga. Usa el CV de la persona o, si aún no lo subió, uno de ejemplo. Cada cambio de diseño la actualiza tras una breve pausa; mientras se prepara queda la hoja anterior, atenuada.
 */
type State = { k: "loading"; prev?: DesignPreview } | { k: "ready"; preview: DesignPreview } | { k: "error"; message: string }

export function CvPreview() {
  const design = useAtsDesign()
  const cv = useSearchProfile()?.cv ?? null
  const [state, setState] = useState<State>({ k: "loading" })
  const [page, setPage] = useState(1)
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const key = JSON.stringify(design)

  // Pide el PDF real tras una pausa (cada ajuste lo cambia: no se genera uno por cada clic).
  useEffect(() => {
    const ctl = new AbortController()
    const t = setTimeout(() => {
      designPreviewClient(cv, ctl.signal)
        .then((preview) => !ctl.signal.aborted && (setState({ k: "ready", preview }), setPage((p) => Math.min(p, preview.pages))))
        .catch((e: Error) => !ctl.signal.aborted && e.name !== "AbortError" && setState({ k: "error", message: e.message }))
    }, 450)
    queueMicrotask(() => setState((s) => (s.k === "ready" ? { k: "loading", prev: s.preview } : s.k === "loading" ? s : { k: "loading" })))
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [key, cv])

  const shown = state.k === "ready" ? state.preview : state.k === "loading" ? state.prev : undefined

  // Dibuja la hoja elegida en vectorial, al doble de la resolución de la pantalla.
  useEffect(() => {
    const el = canvas.current
    const holder = box.current
    if (!shown || !el || !holder) return
    let cancelled = false
    void (async () => {
      const pdfjs = await import("pdfjs-dist")
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
      const doc = await pdfjs.getDocument({ data: shown.bytes.slice() }).promise
      const pg = await doc.getPage(Math.min(page, doc.numPages))
      if (cancelled) return
      const base = pg.getViewport({ scale: 1 })
      const css = holder.clientWidth / base.width
      const quality = Math.max(2, window.devicePixelRatio || 1) * 1.5
      const viewport = pg.getViewport({ scale: css * quality })
      el.width = Math.floor(viewport.width)
      el.height = Math.floor(viewport.height)
      await pg.render({ canvas: el, viewport }).promise
    })().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [shown, page])

  if (state.k === "error") {
    return (
      <p role="alert" className="text-sm text-destructive">
        {state.message}
      </p>
    )
  }
  const pages = shown?.pages ?? 1
  const layout = shown?.layout
  return (
    <section aria-label="Vista previa del CV" className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{shown ? (shown.sample ? "Vista previa con un CV de ejemplo. Sube el tuyo para verla con tus datos." : "Vista previa con tu CV.") : "Preparando la vista previa…"}</p>
        {state.k === "loading" && <Spinner aria-label="Actualizando la vista previa" />}
      </div>
      <div ref={box} className="rounded-xl border bg-muted p-2">
        <canvas ref={canvas} aria-label={`Hoja ${page} de ${pages} del CV`} className={`block h-auto w-full rounded-md transition-opacity motion-reduce:transition-none ${state.k === "loading" ? "opacity-60" : ""}`} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon" aria-label="Hoja anterior" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            <ChevronLeftIcon />
          </Button>
          <span className="text-xs text-muted-foreground" aria-live="polite">
            Hoja {Math.min(page, pages)} de {pages}
          </span>
          <Button type="button" variant="ghost" size="icon" aria-label="Hoja siguiente" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))}>
            <ChevronRightIcon />
          </Button>
        </div>
        {layout && layout.target !== "auto" && (
          <p className="text-xs text-muted-foreground">{layout.fitted ? (layout.compacted ? "Compactado para que quepa." : "Cabe con tu diseño.") : `No cabe en ${layout.target === "one" ? "una hoja" : "dos"}: quedó en ${layout.pages}.`}</p>
        )}
      </div>
    </section>
  )
}
