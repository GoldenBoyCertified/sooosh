"use client"

import type { ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { AtsContext, AtsHero } from "@/components/ats/ats-context"
import { AtsResult } from "@/components/ats/ats-result"
import { AtsStages } from "@/components/ats/ats-stages"
import { isBusy, useAtsGeneration } from "@/components/ats/use-ats-generation"
import { PageShell } from "@/components/common/page-shell"
import { CvFileCard, type CvFile } from "@/components/cv/cv-file-card"
import { BlurReveal } from "@/components/motion/blur-reveal"
import { SwapText } from "@/components/motion/swap-text"
import { Button } from "@/components/ui/button"
import type { AtsBundle } from "@/lib/ats/client"
import { TRANSITION_IN, TRANSITION_OUT } from "@/lib/motion"
import type { CV } from "@/lib/schemas/cv"

/** Aparece y desaparece abriendo y cerrando su alto (con fundido) para que lo de abajo se acomode sin saltos; mismas duraciones que el resto de la app. Sin «reducir movimiento» no anima. */
function Reveal({ show, children }: { show: boolean; children: ReactNode }) {
  const reduce = useReducedMotion()
  if (reduce) return show ? <div>{children}</div> : null
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div className="overflow-hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1, transition: TRANSITION_IN }} exit={{ height: 0, opacity: 0, transition: TRANSITION_OUT }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/**
 * Pantalla «Optimizar para ATS» (todo dentro de `PageShell`, ancho «narrow»). Cambia con lo que pasa al generar (Juan, 30-nov-2026):
 *  · en reposo: título con la afinidad del archivo original, qué es un ATS, la tarjeta del CV, «Generar versión ATS» y «Lo que le falta a tu CV»;
 *  · al generar: «Lo que le falta» desaparece hacia abajo con desenfoque (`BlurReveal`), los pasos del proceso aparecen ARRIBA del título y el botón pasa a «Cancelar» (peligro, en el mismo sitio);
 *  · al terminar: el mismo título con la afinidad NUEVA y, de descripción, el aviso (disclaimer); debajo, la verificación y las descargas.
 */
export function AtsScreen({ cv, file, sourceText, savedExtras, ats, cvFile, onBack, onChangeFile }: {
  cv: CV
  file: { id: string; name: string; size: number }
  sourceText: string | undefined
  savedExtras?: AtsBundle["extras"]
  /** afinidad del archivo original: `undefined` = midiendo, `null` = no se pudo medir */
  ats: { percent: number } | null | undefined
  cvFile: CvFile
  onBack: () => void
  onChangeFile: () => void
}) {
  const { phase, generate, reverify, cancel, hasSummary } = useAtsGeneration({ cv, sourceText, savedExtras })
  const busy = isBusy(phase)
  const done = phase.k === "verified" ? phase : null
  // Con la versión ya generada, el título lleva la afinidad NUEVA y la descripción pasa a ser el aviso.
  const heroAts = done ? { percent: done.view.percent } : ats
  return (
    <PageShell width="narrow" title="Optimizar para ATS" back={{ onClick: onBack }} className="justify-center gap-6">
      <Reveal show={busy}>
        <AtsStages phase={phase} hasSummary={hasSummary} />
      </Reveal>
      <AtsHero ats={heroAts} description={done?.view.disclaimer} />
      <CvFileCard file={{ ...cvFile, ats: null }} onChange={onChangeFile} />
      <section aria-label="Versión ATS" className="flex flex-col gap-6">
        {/* El botón de generar y el de cancelar ocupan el mismo sitio; al cambiar, el texto se reemplaza con desenfoque + desplazamiento. */}
        {phase.k !== "error" && (
          <SwapText id={busy ? "cancelar" : done || phase.k === "ready" ? "de-nuevo" : "generar"} className="self-start">
            {busy ? (
              <Button variant="destructive" onClick={cancel}>
                Cancelar
              </Button>
            ) : done || phase.k === "ready" ? (
              <Button variant="ghost" className="text-muted-foreground" onClick={() => void generate()}>
                Generar de nuevo
              </Button>
            ) : (
              <Button onClick={() => void generate()}>Generar versión ATS</Button>
            )}
          </SwapText>
        )}
        {phase.k === "error" && (
          <div className="flex flex-col gap-2">
            <p role="alert" className="text-sm text-destructive">
              {phase.message}
            </p>
            <Button className="self-start" variant="outline" onClick={() => void generate()}>
              Intentar de nuevo
            </Button>
          </div>
        )}
        <AtsResult phase={phase} onReverify={() => (phase.k === "ready" ? reverify(phase.bundle) : undefined)} />
      </section>
      {/* «Lo que le falta a tu CV» solo se ve en reposo: al generar se desvanece hacia abajo (la microinteracción `BlurReveal`) y vuelve si se cancela. */}
      <BlurReveal show={phase.k === "idle" || phase.k === "error"}>
        <AtsContext cv={cv} file={file} sourceText={sourceText} />
      </BlurReveal>
    </PageShell>
  )
}
