"use client"

import { useEffect, useState, type ReactNode } from "react"
import { ArrowLeftIcon } from "@/components/icons"
import { toast } from "sonner"
import { TopicRow } from "@/components/ats/topic-row"
import { DownloadButton } from "@/components/ats/download-button"
import { CvFileCard } from "@/components/cv/cv-file-card"
import { SheetsViewer } from "@/components/settings/sheets-viewer"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Tabs } from "@/components/ui/tabs"
import { PillTabsList, PillTabsTrigger } from "@/components/pill-tabs"
import { RewritesList } from "@/components/ats/rewrites-list"
import { AdjustmentsList } from "@/components/ats/adjustments-list"
import { adjustmentsClient, renderDocClient, renderSavedAtsClient, renderSavedPreviewClient, saveBlob, type AdjustmentView, type AtsBundle, type DesignPreview } from "@/lib/ats/client"
import { useAtsDesign } from "@/lib/ats/design-store"
import { generatedFile, type AtsFormat } from "@/lib/ats/files"
import { designStamp } from "@/lib/ats/local-version"
import type { VerifyView } from "@/lib/ats/verify"
import type { CV } from "@/lib/schemas/cv"

type Tab = "optimized" | "original"

/**
 * Pantalla de resultado de «Optimizar para ATS» (Juan, 3-dic-2026): la MISMA estructura de «Personalizar diseño». A la izquierda un panel con el resultado (afinidad, archivo, botones, revisión por grupos) y lo esencial (revisión y qué cambiamos; el diseño se ajusta solo en Ajustes);
 * diseño; a la derecha la vista previa EN VIVO de TU CV con pestañas para pasar rápido entre «CV optimizado (ATS)» y «CV original» (tu CV tal cual, sin lo que agregó la optimización, con el mismo diseño). Cada cambio
 * de diseño vuelve a dibujar la hoja; la descarga sale con lo que se ve. El diseño NO lo toca la optimización (docs/REGLAS-DISENO-ATS.md). El porcentaje es el de la versión que se generó: si cambias el diseño después, se avisa
 * que hay que generar una nueva versión para recalcularlo.
 */
export function AtsResultStudio({ cv, sourceText, fresh, view, meta, validatedBadge, onBack, onChangeFile, onGenerate, onReverify, format, onFormatChange }: {
  cv: CV
  sourceText: string | undefined
  /** la generación recién hecha (con sus archivos y lo que devolvió la IA); `null` = versión guardada en la cuenta */
  fresh: AtsBundle | null
  view: VerifyView
  meta: { pdfName: string; docxName: string; pages: number }
  validatedBadge: ReactNode
  onBack: () => void
  onChangeFile: () => void
  onGenerate: () => void
  /** solo si los archivos se generaron pero falta verificarlos */
  onReverify?: () => void
  format: AtsFormat
  onFormatChange: (f: AtsFormat) => void
}) {
  const design = useAtsDesign()
  const [baseline] = useState(() => designStamp(design)) // el diseño con el que se generó la versión que se muestra
  const stale = designStamp(design) !== baseline
  const [tab, setTab] = useState<Tab>("optimized")
  const [shown, setShown] = useState<Partial<Record<Tab, { key: string; preview: DesignPreview }>>>({})
  const [error, setError] = useState("")
  const [downloading, setDownloading] = useState(false)
  const [adjustments, setAdjustments] = useState<AdjustmentView[]>([])
  const [skip, setSkip] = useState<string[]>([]) // los ajustes que la persona rechazó
  const [rewrites, setRewrites] = useState<{ before: string; after: string }[]>([]) // las viñetas reescritas que la persona aceptó
  const key = JSON.stringify(tab === "original" ? { design } : { design, skip, rewrites })

  useEffect(() => {
    const ctl = new AbortController()
    adjustmentsClient({ cv, sourceText, extras: fresh?.extras, summary: fresh?.summary }, ctl.signal)
      .then(setAdjustments)
      .catch(() => undefined) // sin la lista, la pantalla sigue con el CV optimizado completo
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide una vez por CV
  }, [])

  useEffect(() => {
    const cur = shown[tab]
    if (cur?.key === key) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      const job =
        tab === "original"
          ? renderDocClient({ cv, plain: true }, ctl.signal)
          : fresh
            ? renderDocClient({ cv, sourceText, extras: fresh.extras, summary: fresh.summary, skip, rewrites }, ctl.signal)
            : skip.length || rewrites.length
              ? renderDocClient({ cv, skip, rewrites }, ctl.signal)
              : renderSavedPreviewClient(ctl.signal)
      job
        .then((preview) => {
          if (ctl.signal.aborted) return
          setShown((s) => ({ ...s, [tab]: { key, preview } }))
          setError("")
        })
        .catch((e: Error) => {
          if (ctl.signal.aborted || e.name === "AbortError") return
          setError(e.message)
        })
    }, 150)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide al cambiar el diseño o la pestaña
  }, [tab, key])

  const picked = generatedFile(meta, format)
  async function download() {
    setDownloading(true)
    try {
      if (fresh && !stale && !skip.length && !rewrites.length) saveBlob(fresh[format].blob, fresh[format].name) // exactamente lo que se verificó
      else if (fresh) {
        const p = await renderDocClient({ cv, sourceText, extras: fresh.extras, summary: fresh.summary, skip, rewrites }, undefined, true)
        const f = format === "pdf" ? p.pdf : p.docx
        if (f) saveBlob(f.blob, f.name)
      } else if (skip.length || rewrites.length) {
        const p = await renderDocClient({ cv, skip, rewrites }, undefined, true)
        const f = format === "pdf" ? p.pdf : p.docx
        if (f) saveBlob(f.blob, f.name)
      } else {
        const r = await renderSavedAtsClient()
        saveBlob(r[format].blob, r[format].name)
      }
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDownloading(false)
    }
  }

  const current = shown[tab]
  return (
    <div className="fixed inset-0 z-30 flex flex-col gap-3 bg-background p-3 md:flex-row">
      <div className="flex h-1/2 min-h-0 w-full shrink-0 flex-col rounded-2xl bg-muted md:h-full md:w-96">
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
          <Button type="button" variant="ghost" size="sm" className="-ml-2.5 self-start text-muted-foreground" onClick={onBack}>
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Volver al inicio
          </Button>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-medium">Tu versión ATS está lista</h1>
              <Badge variant="secondary" className="tabular-nums">
                {view.percent} %
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">{view.disclaimer}</p>
          </div>
          <CvFileCard file={{ name: picked.name, detail: picked.detail, ats: null }} onChange={onChangeFile} badge={validatedBadge} readOnly />
          {onReverify && (
            <Button variant="ghost" className="self-start text-muted-foreground" onClick={onReverify}>
              Verificar de nuevo
            </Button>
          )}
          {view.topics && view.topics.length > 0 && (
            <>
              <Separator />
              <section className="flex flex-col gap-2">
                <div className="flex flex-col gap-0.5">
                  <h2 className="text-sm font-medium">Nota por tópico</h2>
                  <p className="text-xs text-muted-foreground">Según nuestras reglas de formato.</p>
                </div>
                <ul className="flex flex-col gap-2">
                  {view.topics.map((t) => (
                    <TopicRow key={t.id} topic={t} />
                  ))}
                </ul>
              </section>
            </>
          )}
          <Separator />
          <section className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-sm font-medium">Revisión ATS</h2>
              <p className="text-xs text-muted-foreground">Lo que revisamos en el archivo que se generó.</p>
            </div>
            <ul className="flex flex-col gap-2">
              {view.groups.map((g) => (
                <li key={g.group} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">{g.label}</span>
                  <Badge variant={g.status === "ok" ? "secondary" : "outline"} className="shrink-0">
                    {g.status === "ok" ? "Cumple" : `Por revisar (${g.failed})`}
                  </Badge>
                </li>
              ))}
            </ul>
          </section>
          <Separator />
          <section className="flex flex-col gap-6">
            <div className="flex flex-col gap-0.5">
              <h2 className="text-sm font-medium">Redacción con IA local</h2>
              <p className="text-xs text-muted-foreground">Viñetas que abren con «Responsable de…», con un verbo de acción. Solo se aplican si las aceptas.</p>
            </div>
            <RewritesList cv={cv} accepted={rewrites} onChange={setRewrites} />
          </section>
          {adjustments.length > 0 && (
            <>
              <Separator />
              <section className="flex flex-col gap-6">
                <div className="flex flex-col gap-0.5">
                  <h2 className="text-sm font-medium">Ajustes propuestos</h2>
                  <p className="text-xs text-muted-foreground">Acepta o rechaza cada uno; el CV se actualiza al instante.</p>
                </div>
                <AdjustmentsList items={adjustments} skip={skip} onToggle={(id, ok) => setSkip((cur) => (ok ? cur.filter((x) => x !== id) : [...cur, id]))} />
                {skip.length > 0 && <p className="text-xs text-muted-foreground">El porcentaje es el de la versión generada; genera una nueva para recalcularlo.</p>}
              </section>
            </>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border/40 p-4">
          <Button variant="outline" onClick={onGenerate}>
            Nueva versión
          </Button>
          <DownloadButton format={format} label={picked.label} onFormatChange={onFormatChange} onDownload={() => void download()} downloading={downloading} />
        </div>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <PillTabsList>
            <PillTabsTrigger value="optimized">CV optimizado (ATS)</PillTabsTrigger>
            <PillTabsTrigger value="original">CV original</PillTabsTrigger>
          </PillTabsList>
        </Tabs>
        <div className="flex min-h-0 w-full flex-1">
          <SheetsViewer preview={current?.preview ?? null} pending={!!current && current.key !== key && !error} error={error} loadingText={tab === "original" ? "Preparando tu CV original…" : "Preparando tu CV optimizado…"} />
        </div>
      </div>
    </div>
  )
}
