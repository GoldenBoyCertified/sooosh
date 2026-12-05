"use client"

import { useEffect, useState } from "react"
import { ArrowLeftIcon } from "lucide-react"
import { toast } from "sonner"
import { DownloadButton } from "@/components/ats/download-button"
import { SheetsViewer } from "@/components/settings/sheets-viewer"
import { Button } from "@/components/ui/button"
import { renderDocClient, saveBlob, type DesignPreview } from "@/lib/ats/client"
import { useAtsDesign } from "@/lib/ats/design-store"
import { cvJsonBlob } from "@/lib/cv/json-export"
import { ADJUSTMENT_IDS } from "@/lib/ats/model"
import type { CV } from "@/lib/schemas/cv"

/** «Tal como lo escribiste»: ningún ajuste ATS, SALVO las fechas, que sí salen en un solo formato («MM/AAAA») para que el CV sea consistente (ATS-E2). */
const KEEP_AS_WRITTEN = ADJUSTMENT_IDS.filter((id) => id !== "dates")

type Format = "pdf" | "docx" | "json"
const OPTIONS = [
  { value: "pdf", label: "PDF" },
  { value: "docx", label: "Word" },
  { value: "json", label: "JSON" },
] as const satisfies readonly { value: Format; label: string }[]
const LABEL: Record<Format, string> = { pdf: "PDF", docx: "Word", json: "JSON" }

/**
 * Vista previa de «Your resume» antes de descargar (Juan, 4-dic-2026): primero se ve cómo queda el CV con el diseño elegido en «Personalizar diseño» y SOLO ENTONCES se descarga (PDF, Word o JSON). El contenido va
 * TAL COMO LO ESCRIBIÓ la persona (sin los ajustes de la versión ATS: cargos y orden quedan como están), salvo las fechas, que salen en un solo formato. El diseño es el de Ajustes: aquí no se cambia. La descarga sale exactamente del mismo
 * documento que se ve; el JSON es el CV en nuestro formato.
 */
export function ResumePreviewStudio({ cv, onBack }: { cv: CV; onBack: () => void }) {
  const design = useAtsDesign()
  const key = JSON.stringify(design)
  const [shown, setShown] = useState<{ key: string; preview: DesignPreview } | null>(null)
  const [error, setError] = useState("")
  const [format, setFormat] = useState<Format>("pdf")
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (shown?.key === key) return
    const ctl = new AbortController()
    renderDocClient({ cv, skip: KEEP_AS_WRITTEN }, ctl.signal)
      .then((preview) => {
        if (ctl.signal.aborted) return
        setShown({ key, preview })
        setError("")
      })
      .catch((e: Error) => {
        if (!ctl.signal.aborted && e.name !== "AbortError") setError(e.message)
      })
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide al abrir y si cambia el diseño
  }, [key])

  async function download() {
    setDownloading(true)
    try {
      if (format === "json") {
        const j = cvJsonBlob(cv)
        saveBlob(j.blob, j.name)
      } else {
        // Se vuelve a dibujar pidiendo los dos archivos; es el mismo documento y el mismo diseño que se ve.
        const p = await renderDocClient({ cv, skip: KEEP_AS_WRITTEN }, undefined, true)
        const f = format === "pdf" ? p.pdf : p.docx
        if (f) saveBlob(f.blob, f.name)
      }
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col gap-3 bg-background p-3 md:flex-row">
      <div className="flex h-1/2 min-h-0 w-full shrink-0 flex-col rounded-2xl border border-border/40 bg-card md:h-full md:w-96">
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
          <Button type="button" variant="ghost" size="sm" className="-ml-2.5 self-start text-muted-foreground" onClick={onBack}>
            <ArrowLeftIcon data-icon="inline-start" aria-hidden />
            Volver a mi perfil
          </Button>
          <div className="flex flex-col gap-2">
            <h1 className="text-lg font-medium">Así queda tu CV</h1>
            <p className="text-xs text-muted-foreground">Con el diseño de Ajustes y tu contenido tal como lo escribiste.</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border/40 p-4">
          <DownloadButton format={format} options={OPTIONS} label={LABEL[format]} onFormatChange={setFormat} onDownload={() => void download()} downloading={downloading} disabled={format !== "json" && !shown && !error} />
        </div>
      </div>
      <div className="flex min-h-0 min-w-0 flex-1">
        <SheetsViewer preview={shown?.preview ?? null} pending={!!shown && shown.key !== key && !error} error={error} loadingText="Preparando tu CV…" />
      </div>
    </div>
  )
}
