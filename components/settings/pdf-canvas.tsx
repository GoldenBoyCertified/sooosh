"use client"

import { useEffect, useRef, useState } from "react"

/**
 * Una hoja de un PDF dibujada con PDF.js en VECTORIAL: se vuelve a dibujar a la resolución real de su caja (por el ancho que tenga en pantalla) multiplicada por `quality` y por la densidad de la pantalla, así que
 * se ve nítida al máximo. Sirve tanto para una miniatura como para la hoja grande de la vista previa.
 */
export function PdfCanvas({ bytes, page = 1, quality = 2, label, className }: { bytes: Uint8Array; page?: number; /** múltiplo de la resolución de la pantalla (mínimo ×2 de densidad) */ quality?: number; label: string; className?: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const el = holder.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(Math.round(el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const el = canvas.current
    if (!el || width === 0) return
    let cancelled = false
    void (async () => {
      const pdfjs = await import("pdfjs-dist")
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
      const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise
      const pg = await doc.getPage(Math.min(Math.max(1, page), doc.numPages))
      if (cancelled) return
      const base = pg.getViewport({ scale: 1 })
      const viewport = pg.getViewport({ scale: (width / base.width) * Math.max(2, window.devicePixelRatio || 1) * (quality / 2) })
      el.width = Math.floor(viewport.width)
      el.height = Math.floor(viewport.height)
      await pg.render({ canvas: el, viewport }).promise
    })().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [bytes, page, width, quality])

  return (
    <div ref={holder} className={className}>
      <canvas ref={canvas} aria-label={label} className="block h-auto w-full" />
    </div>
  )
}
