"use client"

import { useEffect, useRef, useState } from "react"
import type { PDFDocumentProxy } from "pdfjs-dist"

/** Cada PDF se abre una sola vez aunque se dibujen varias hojas suyas (la vista previa dibuja todas, una debajo de otra). */
const docs = new WeakMap<Uint8Array, Promise<PDFDocumentProxy>>()
function openDoc(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  let p = docs.get(bytes)
  if (!p) {
    p = import("pdfjs-dist").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
      return pdfjs.getDocument({ data: bytes.slice() }).promise
    })
    docs.set(bytes, p)
  }
  return p
}

/**
 * Una hoja de un PDF dibujada con PDF.js en vectorial y AJUSTADA AL ANCHO de su caja (la altura sale de la proporción de la hoja): se vuelve a dibujar a la resolución real (× la densidad de la pantalla × 1,5), así se ve
 * con mucho detalle. Cuando llega un PDF nuevo (la vista previa en vivo) la hoja se dibuja primero fuera de pantalla y se copia de una vez al lienzo visible: nunca parpadea ni queda en blanco entre un cambio y el siguiente.
 */
export function PdfPage({ bytes, page = 1, label }: { bytes: Uint8Array; page?: number; label: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(0)
  const [ratio, setRatio] = useState(297 / 210) // alto / ancho; se corrige con la hoja real al dibujarla

  useEffect(() => {
    const el = holder.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(Math.round(el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const target = canvas.current
    if (!target || width === 0) return
    let cancelled = false
    void (async () => {
      const doc = await openDoc(bytes)
      const pg = await doc.getPage(Math.min(Math.max(1, page), doc.numPages))
      if (cancelled) return
      const base = pg.getViewport({ scale: 1 })
      const viewport = pg.getViewport({ scale: (width / base.width) * Math.max(2, window.devicePixelRatio || 1) * 1.5 })
      const off = document.createElement("canvas")
      off.width = Math.floor(viewport.width)
      off.height = Math.floor(viewport.height)
      await pg.render({ canvas: off, viewport }).promise
      if (cancelled) return
      target.width = off.width
      target.height = off.height
      target.getContext("2d")?.drawImage(off, 0, 0)
      setRatio(base.height / base.width)
    })().catch(() => {})
    return () => {
      cancelled = true
    }
  }, [bytes, page, width])

  return (
    <div ref={holder} className="w-full">
      {/* La altura sale de la proporción real de la hoja (A4 o Carta): se mide al dibujar, no es una clase. */}
      <div style={{ aspectRatio: `1 / ${ratio}` }}>
        <canvas ref={canvas} aria-label={label} className="block size-full rounded-4xl bg-white" />
      </div>
    </div>
  )
}
