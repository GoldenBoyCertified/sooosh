"use client"

import { useEffect, useRef, useState } from "react"

/**
 * Una hoja de un PDF dibujada con PDF.js en vectorial y AJUSTADA al espacio que le dan (cabe entera, sin recortarse): se vuelve a dibujar a la resolución real de su caja (× la densidad de la pantalla × 1,5). Cuando llega un PDF nuevo
 * (la vista previa en vivo) la hoja se dibuja primero fuera de pantalla y se copia de una vez al lienzo visible: así nunca parpadea ni queda en blanco entre un cambio y el siguiente.
 */
export function PdfPage({ bytes, page = 1, label }: { bytes: Uint8Array; page?: number; label: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [css, setCss] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const el = holder.current
    if (!el) return
    const ro = new ResizeObserver(() => setBox({ w: Math.round(el.clientWidth), h: Math.round(el.clientHeight) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const target = canvas.current
    if (!target || box.w === 0 || box.h === 0) return
    let cancelled = false
    void (async () => {
      const pdfjs = await import("pdfjs-dist")
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
      const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise
      const pg = await doc.getPage(Math.min(Math.max(1, page), doc.numPages))
      if (cancelled) return
      const base = pg.getViewport({ scale: 1 })
      const fit = Math.min(box.w / base.width, box.h / base.height)
      const viewport = pg.getViewport({ scale: fit * Math.max(2, window.devicePixelRatio || 1) * 1.5 })
      const off = document.createElement("canvas")
      off.width = Math.floor(viewport.width)
      off.height = Math.floor(viewport.height)
      await pg.render({ canvas: off, viewport }).promise
      if (cancelled) return
      target.width = off.width
      target.height = off.height
      target.getContext("2d")?.drawImage(off, 0, 0)
      setCss({ w: Math.floor(base.width * fit), h: Math.floor(base.height * fit) })
    })().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [bytes, page, box.w, box.h])

  return (
    <div ref={holder} className="flex size-full items-center justify-center">
      {/* El tamaño en pantalla sale de la medición (ajuste a la caja), no de una clase: por eso va en línea. */}
      <canvas ref={canvas} aria-label={label} className="block rounded-sm bg-white" style={css.w ? { width: css.w, height: css.h } : { display: "none" }} />
    </div>
  )
}
