"use client"

import { useState } from "react"
import { CheckIcon, DownloadIcon } from "lucide-react"
import { LayoutGroup } from "motion/react"
import { AtsChanges } from "@/components/ats/ats-changes"
import { AtsContext, AtsHero } from "@/components/ats/ats-context"
import { AtsResult } from "@/components/ats/ats-result"
import { AtsStages } from "@/components/ats/ats-stages"
import { isBusy, useAtsGeneration } from "@/components/ats/use-ats-generation"
import { useOriginalFindings } from "@/components/ats/use-original-findings"
import { PageShell } from "@/components/common/page-shell"
import { CvFileCard, type CvFile } from "@/components/cv/cv-file-card"
import { HUB_BADGE } from "@/components/cv/cv-hub"
import { FlowBlock, FlowPresence } from "@/components/motion/flow-block"
import { SwapText } from "@/components/motion/swap-text"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { saveBlob, type AtsBundle } from "@/lib/ats/client"
import { ATS_FORMAT_OPTIONS, generatedFile, type AtsFormat } from "@/lib/ats/files"
import type { CV } from "@/lib/schemas/cv"

/**
 * Pantalla «Optimizar para ATS» (todo dentro de `PageShell`, ancho «narrow»). Cambia con lo que pasa al generar (Juan, 30-nov-2026):
 *  · en reposo: título con la afinidad del archivo original, qué es un ATS, la tarjeta del CV, «Generar versión ATS» y «Lo que le falta a tu CV»;
 *  · al generar: «Lo que le falta» desaparece hacia abajo con desenfoque, los pasos del proceso aparecen DEBAJO de la tarjeta del CV y el botón pasa a «Cancelar» (peligro, en el mismo sitio);
 *    todo con `FlowBlock`: los bloques se deslizan a su nueva posición con el resorte suave en vez de saltar;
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
  const original = useOriginalFindings({ cv, file, sourceText })
  const [format, setFormat] = useState<AtsFormat>("pdf")
  const busy = isBusy(phase)
  const done = phase.k === "verified" ? phase : null
  // Con la versión ya generada (verificada o no): la tarjeta muestra el archivo generado, con un desplegable para elegir PDF o Word.
  const bundle = phase.k === "verified" || phase.k === "ready" ? phase.bundle : null
  const picked = bundle ? generatedFile(bundle, format) : null
  // Con la versión generada, el título lleva la afinidad NUEVA y la descripción pasa a ser el aviso.
  const heroAts = done ? { percent: done.view.percent } : ats
  const validatedBadge = done && (
    <Badge variant={done.view.validated ? "default" : "outline"} className={HUB_BADGE}>
      {done.view.validated && <CheckIcon data-icon="inline-start" />}
      {done.view.validated ? "Validado" : done.view.labelText}
    </Badge>
  )
  return (
    <PageShell width="narrow" title="Optimizar para ATS" back={{ onClick: onBack, text: "Volver al inicio" }} className="relative justify-center gap-6">
      {/* Cada bloque se desliza a su nueva posición (resorte suave) cuando otro aparece o desaparece; los que entran y salen lo hacen con desenfoque + desplazamiento. */}
      <LayoutGroup>
        <FlowBlock>
          <AtsHero ats={heroAts} description={done?.view.disclaimer} />
        </FlowBlock>
        <FlowBlock>
          {picked ? (
            <CvFileCard
              file={{ name: picked.name, detail: picked.detail, ats: null }}
              onChange={onChangeFile}
              badge={validatedBadge}
              format={{ value: format, options: ATS_FORMAT_OPTIONS, onValueChange: (v) => setFormat(v as AtsFormat) }}
            />
          ) : (
            <CvFileCard file={{ ...cvFile, ats: null }} onChange={onChangeFile} />
          )}
        </FlowBlock>
        {/* Los pasos del proceso van DEBAJO de la tarjeta del CV (Juan, 30-nov-2026): lo de arriba no se mueve cuando aparecen. */}
        <FlowPresence>
          {busy && (
            <FlowBlock presence key="pasos">
              <AtsStages phase={phase} hasSummary={hasSummary} />
            </FlowBlock>
          )}
        </FlowPresence>
        <FlowBlock>
          <section aria-label="Versión ATS" className="flex flex-col gap-6">
            {/* El botón de generar y el de cancelar ocupan el mismo sitio; al cambiar, el texto se reemplaza con desenfoque + desplazamiento. */}
            {phase.k !== "error" && (
              <SwapText id={busy ? "cancelar" : bundle ? "versiones" : "generar"} className="self-start">
                {busy ? (
                  <Button variant="destructive" onClick={cancel}>
                    Cancelar
                  </Button>
                ) : picked ? (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => void generate()}>
                      Generar nueva versión
                    </Button>
                    <Button onClick={() => saveBlob(picked.blob, picked.name)}>
                      <DownloadIcon data-icon="inline-start" aria-hidden />
                      Descargar {picked.label}
                    </Button>
                  </div>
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
        </FlowBlock>
        {/* «Lo que le falta a tu CV» solo se ve en reposo: al generar se desvanece hacia abajo y vuelve si se cancela. Con la versión verificada, en su lugar va «Lo que cambiamos». */}
        <FlowPresence>
          {(phase.k === "idle" || phase.k === "error") && (
            <FlowBlock presence key="falta">
              <AtsContext state={original} />
            </FlowBlock>
          )}
          {done && (
            <FlowBlock presence key="cambios">
              <AtsChanges original={original} view={done.view} />
            </FlowBlock>
          )}
        </FlowPresence>
      </LayoutGroup>
    </PageShell>
  )
}
