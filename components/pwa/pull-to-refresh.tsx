"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Spinner } from "@/components/ui/spinner"
import { runPullRefresh } from "@/lib/client/pull-refresh"

/**
 * Jalar hacia abajo para recargar (Juan, 29-dic-2026). Solo en la app INSTALADA (modo `standalone`): ahí iOS no trae el gesto del navegador; en Safari normal ya lo hay y no se duplica.
 * No estorba a lo que ya funciona: solo se arma si la página está arriba del todo, el dedo baja más de lo que se mueve de lado, y el toque NO empezó dentro de un drawer, un diálogo, un
 * carrusel horizontal (`data-no-ptr`) ni un campo de texto. El indicador va EN el flujo de la página (arriba de todo) y empuja el contenido hacia abajo mientras se jala. Al soltar pasado el umbral: recarga los datos de las pantallas
 * registradas (`onPullRefresh`) y los de servidor (`router.refresh()`).
 */
const THRESHOLD = 64
const MAX_PULL = 96
const SKIP = '[data-slot="drawer-popup"],[role="dialog"],[data-no-ptr],input,textarea,select,[contenteditable="true"]'

const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export function PullToRefresh() {
  const router = useRouter()
  const [pull, setPull] = useState(0)
  const [busy, setBusy] = useState(false)
  const state = useRef({ y: 0, x: 0, active: false, pulling: false, busy: false })

  useEffect(() => {
    if (!standalone() || !window.matchMedia("(pointer: coarse)").matches) return
    const s = state.current
    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      const target = e.target as Element | null
      s.active = !s.busy && e.touches.length === 1 && window.scrollY <= 0 && !target?.closest(SKIP)
      s.pulling = false
      s.y = t.clientY
      s.x = t.clientX
    }
    const move = (e: TouchEvent) => {
      if (!s.active) return
      const t = e.touches[0]
      const dy = t.clientY - s.y
      const dx = t.clientX - s.x
      if (!s.pulling) {
        if (Math.abs(dx) > Math.abs(dy) || dy < -4) return void (s.active = false)
        if (dy < 10) return
        s.pulling = true
      }
      if (window.scrollY > 0) return void (s.active = false, s.pulling = false, setPull(0))
      // Con el dedo abajo del todo, la página no rebota a la vez que el indicador.
      if (e.cancelable) e.preventDefault()
      setPull(Math.min(MAX_PULL, dy * 0.5))
    }
    const end = async () => {
      if (!s.pulling) return void (s.active = false)
      s.active = false
      s.pulling = false
      let reached = false
      setPull((p) => ((reached = p >= THRESHOLD), p))
      if (!reached) return void setPull(0)
      s.busy = true
      setBusy(true)
      setPull(THRESHOLD)
      router.refresh()
      await runPullRefresh()
      await new Promise((r) => setTimeout(r, 400))
      s.busy = false
      setBusy(false)
      setPull(0)
    }
    document.addEventListener("touchstart", start, { passive: true })
    document.addEventListener("touchmove", move, { passive: false })
    document.addEventListener("touchend", end)
    document.addEventListener("touchcancel", end)
    return () => {
      document.removeEventListener("touchstart", start)
      document.removeEventListener("touchmove", move)
      document.removeEventListener("touchend", end)
      document.removeEventListener("touchcancel", end)
    }
  }, [router])

  if (pull === 0 && !busy) return null
  const ready = pull >= THRESHOLD
  // En el flujo de la página (arriba de todo): al jalar, el contenido baja con el dedo y el indicador queda en el hueco que se abre, nunca encima de la lista.
  return (
    <div role={busy ? "status" : undefined} aria-hidden={!busy} className="flex items-center justify-center overflow-hidden" style={{ height: pull }}>
      <Spinner className={ready || busy ? "size-5" : "size-5 text-muted-foreground"} style={{ opacity: Math.min(1, pull / THRESHOLD) }} />
      <span className="sr-only">{busy ? "Actualizando" : ""}</span>
    </div>
  )
}
