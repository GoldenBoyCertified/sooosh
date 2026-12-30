"use client"

import { useEffect, useId, useRef, useState, type ReactNode } from "react"
import { useWatch } from "react-hook-form"
import { ChevronDownIcon, ChevronUpIcon } from "@/components/icons"
import { LIST_ICON, ListRow } from "@/components/common/grouped-list"
import { Collapse } from "@/components/motion/collapse"
import { summarizeSection } from "@/lib/cv/section-summary"
import type { CV } from "@/lib/schemas/cv"

/**
 * Una sección de «Your resume» como fila plegable (Juan, 30-dic-2026: carga cognitiva): cerrada muestra su nombre y una línea de resumen («3 cargos · 2 empresas»);
 * abierta, su descripción y sus campos. Los campos SIGUEN MONTADOS al cerrar (`Collapse`): guardan sus valores y la tarjeta de avance o la validación
 * pueden llegar a ellos; para eso la fila escucha `resume-reveal` y se abre si el campo pedido está dentro (o si el pedido es su propio id).
 */
export function ResumeSection({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const cv = useWatch() as unknown as Partial<CV>
  const summary = summarizeSection(id, cv)

  useEffect(() => {
    const onReveal = (e: Event) => {
      const target = (e as CustomEvent<{ target: string }>).detail?.target
      if (!target) return
      const el = document.getElementById(target)
      if (target === id || (el && body.current?.contains(el))) setOpen(true)
    }
    window.addEventListener("resume-reveal", onReveal)
    return () => window.removeEventListener("resume-reveal", onReveal)
  }, [id])

  return (
    <section aria-label={title} className="contents">
      <ListRow
        id={id}
        label={title}
        expanded={open}
        controls={panelId}
        onClick={() => setOpen((o) => !o)}
        end={
          <>
            <span className={`max-w-40 truncate text-sm ${summary.empty ? "text-muted-foreground" : "text-foreground/70"}`}>{summary.text}</span>
            {open ? <ChevronUpIcon aria-hidden className={`${LIST_ICON} text-muted-foreground`} /> : <ChevronDownIcon aria-hidden className={`${LIST_ICON} text-muted-foreground`} />}
          </>
        }
      />
      <div id={panelId} ref={body}>
        <Collapse open={open}>
          <div className="flex flex-col gap-6 px-3 pt-2 pb-6">
            <p className="text-base text-muted-foreground">{description}</p>
            {children}
          </div>
        </Collapse>
      </div>
    </section>
  )
}
