"use client"

import { useRef, useState } from "react"
import { CheckIcon } from "@/components/icons"
import { LayoutGroup } from "motion/react"
import { toast } from "sonner"
import { AtsContext, AtsHero } from "@/components/ats/ats-context"
import { AtsResultStudio } from "@/components/ats/ats-result-studio"
import { AtsStages } from "@/components/ats/ats-stages"
import { DownloadButton } from "@/components/ats/download-button"
import { isBusy, useAtsGeneration } from "@/components/ats/use-ats-generation"
import { useOriginalFindings } from "@/components/ats/use-original-findings"
import { PageShell } from "@/components/common/page-shell"
import { CvFileCard, type CvFile } from "@/components/cv/cv-file-card"
import { HUB_BADGE } from "@/components/cv/cv-hub"
import { FlowBlock, FlowCollapse, FlowPresence } from "@/components/motion/flow-block"
import { SwapText } from "@/components/motion/swap-text"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { renderSavedAtsClient, saveBlob, type AtsBundle } from "@/lib/ats/client"
import { generatedFile, type AtsFormat } from "@/lib/ats/files"
import type { LocalAtsVersion } from "@/lib/ats/local-version"
import type { VerifyView } from "@/lib/ats/verify"
import type { CV } from "@/lib/schemas/cv"

/**
 * Pantalla «Optimizar para ATS» (todo dentro de `PageShell`, ancho «narrow»), con el contenido ANCLADO ARRIBA, bajo la barra, en todos los estados: centrarlo en vertical lo movía cada vez que cambiaba la altura
 * (pasos, resultados) y Juan prefirió que quedara donde aparece al entrar (30-nov-2026). Cambia con lo que pasa al generar:
 *  · en reposo: título con la afinidad del archivo original, qué es un ATS, la tarjeta del CV, «Generar versión ATS» y «Lo que le falta a tu CV»;
 *  · al generar: «Lo que le falta» desaparece hacia abajo con desenfoque, los pasos del proceso aparecen DEBAJO de la tarjeta del CV y el botón pasa a «Cancelar» (peligro, en el mismo sitio);
 *    todo con `FlowBlock`: los bloques se deslizan a su nueva posición con el resorte suave en vez de saltar;
 *  · al terminar: el título pasa a «Tu versión ATS está lista» con la afinidad NUEVA y, de descripción, el aviso (disclaimer); la tarjeta muestra el archivo con su desplegable y debajo van los dos botones.
 */
export function AtsScreen({ cv, file, sourceText, savedExtras, cvValidatedAt, localVersion, ats, cvFile, onBack, onChangeFile }: {
  /** la última versión generada con este CV, guardada en este navegador */
  localVersion?: LocalAtsVersion
  /** cuándo se validó este CV: la versión guardada en la cuenta solo se muestra si salió de esa validación */
  cvValidatedAt?: string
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
  const { phase, generate, reverify, cancel, hasSummary } = useAtsGeneration({ cv, sourceText, savedExtras, cvValidatedAt, localVersion })
  const original = useOriginalFindings({ cv, file, sourceText })
  const [format, setFormat] = useState<AtsFormat>("pdf")
  const [downloading, setDownloading] = useState(false)
  // El porcentaje que se veía al empezar a generar: el título se oculta durante el análisis y, al volver, el número gira desde ese valor hasta el nuevo (efecto «number pop-in»).
  const [fromPercent, setFromPercent] = useState<number | undefined>(undefined)
  // Los archivos de una versión GUARDADA no están en el navegador: se vuelven a armar en el servidor la primera vez que se descargan.
  const rendered = useRef<ReturnType<typeof renderSavedAtsClient> | null>(null)
  const busy = isBusy(phase)

  // Lo que se muestra de la versión (recién generada o guardada en la cuenta): el resultado de la verificación, los archivos y los avisos.
  const fresh = phase.k === "verified" || phase.k === "ready" ? phase.bundle : null
  const view: VerifyView | null = phase.k === "verified" ? phase.view : phase.k === "saved" ? phase.info.view : null
  const meta = fresh ? { pdfName: fresh.pdf.name, docxName: fresh.docx.name, pages: fresh.pages } : phase.k === "saved" ? phase.info : null
  const picked = meta ? generatedFile(meta, format) : null
  // Con la versión verificada, el título lleva la afinidad NUEVA y la descripción pasa a ser el aviso.
  const heroAts = view ? { percent: view.percent } : ats
  const validatedBadge = view && (
    <Badge variant={view.validated ? "default" : "outline"} className={HUB_BADGE}>
      {view.validated && <CheckIcon data-icon="inline-start" />}
      {view.validated ? "Validado" : view.labelText}
    </Badge>
  )
  const start = () => {
    setFromPercent(heroAts && typeof heroAts.percent === "number" ? heroAts.percent : undefined)
    void generate()
  }
  const download = async () => {
    if (!picked) return
    if (fresh) return saveBlob(fresh[format].blob, fresh[format].name)
    setDownloading(true)
    try {
      rendered.current ??= renderSavedAtsClient()
      const r = await rendered.current
      saveBlob(r[format].blob, r[format].name)
    } catch (e) {
      rendered.current = null
      toast.error((e as Error).message)
    } finally {
      setDownloading(false)
    }
  }
  // Con una versión lista (recién generada o guardada) la pantalla es la de «Personalizar diseño»: panel a la izquierda y vista previa en vivo a la derecha, con pestañas entre el CV optimizado y el original.
  if (!busy && picked && meta && view) {
    return (
      <AtsResultStudio
        cv={cv}
        sourceText={sourceText}
        fresh={fresh}
        view={view}
        meta={meta}
        validatedBadge={validatedBadge}
        onBack={onBack}
        onChangeFile={onChangeFile}
        onGenerate={start}
        onReverify={phase.k === "ready" ? () => reverify(phase.bundle) : undefined}
        format={format}
        onFormatChange={setFormat}
      />
    )
  }
  return (
    <PageShell width="narrow" title="Optimizar para ATS" back={{ onClick: onBack, text: "Volver al inicio" }} className="relative gap-6">
      {/* Cada bloque se desliza a su nueva posición (resorte suave) cuando otro aparece o desaparece; los que entran y salen lo hacen con desenfoque + desplazamiento. */}
      <LayoutGroup>
        {/* Durante el análisis el título y su descripción no aportan: se ocultan colapsando su alto, muy suave, y vuelven al terminar (con la afinidad nueva) o al cancelar. */}
        <FlowCollapse show={!busy}>
          <AtsHero ats={heroAts} ready={!!view} description={view?.disclaimer} fromPercent={fromPercent} />
        </FlowCollapse>
        <FlowBlock>
          {picked ? (
            <CvFileCard
              file={{ name: picked.name, detail: picked.detail, ats: null }}
              onChange={onChangeFile}
              badge={validatedBadge}
              readOnly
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
              <SwapText id={busy ? "cancelar" : phase.k === "restoring" ? "buscando" : picked ? "versiones" : "generar"} className="self-start">
                {busy ? (
                  <Button variant="destructive" onClick={cancel}>
                    Cancelar
                  </Button>
                ) : phase.k === "restoring" ? (
                  <Button variant="outline" disabled>
                    <Spinner data-icon="inline-start" />
                    Buscando tu última versión
                  </Button>
                ) : picked ? (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={start}>
                      Generar nueva versión
                    </Button>
                    {phase.k === "ready" && (
                      <Button variant="ghost" className="text-muted-foreground" onClick={() => reverify(phase.bundle)}>
                        Verificar de nuevo
                      </Button>
                    )}
                    <DownloadButton format={format} label={picked.label} onFormatChange={setFormat} onDownload={() => void download()} downloading={downloading} />
                  </div>
                ) : (
                  <Button onClick={start}>Generar versión ATS</Button>
                )}
              </SwapText>
            )}
            {phase.k === "error" && (
              <div className="flex flex-col gap-2">
                <p role="alert" className="text-sm text-destructive">
                  {phase.message}
                </p>
                <Button className="self-start" variant="outline" onClick={start}>
                  Intentar de nuevo
                </Button>
              </div>
            )}
          </section>
        </FlowBlock>
        {/* «Lo que le falta a tu CV» solo se ve en reposo: al generar se desvanece hacia abajo y vuelve si se cancela.  */}
        <FlowPresence>
          {(phase.k === "idle" || phase.k === "error") && (
            <FlowBlock presence key="falta">
              <AtsContext state={original} />
            </FlowBlock>
          )}
        </FlowPresence>
      </LayoutGroup>
    </PageShell>
  )
}
