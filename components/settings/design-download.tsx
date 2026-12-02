"use client"

import { useState } from "react"
import { toast } from "sonner"
import { DownloadButton } from "@/components/ats/download-button"
import { designPreviewClient, saveBlob } from "@/lib/ats/client"
import { ATS_FORMAT_OPTIONS, type AtsFormat } from "@/lib/ats/files"
import { useSearchProfile } from "@/lib/profile/search-profile"

/**
 * «Descargar» de Ajustes (Juan, 2-dic-2026): descarga tu CV (PDF o Word, el mismo botón con chevron de la versión ATS) con el diseño actual. Sin CV guardado no hay nada que descargar: queda desactivado y lo dice.
 */
export function DesignDownload() {
  const cv = useSearchProfile()?.cv ?? null
  const [format, setFormat] = useState<AtsFormat>("pdf")
  const [busy, setBusy] = useState(false)
  const label = ATS_FORMAT_OPTIONS.find((o) => o.value === format)!.label
  async function download() {
    if (!cv) return
    setBusy(true)
    try {
      const p = await designPreviewClient(cv, undefined, true)
      const f = format === "pdf" ? p.pdf : p.docx
      if (f) saveBlob(f.blob, f.name)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-1">
      <DownloadButton format={format} label={label} onFormatChange={setFormat} onDownload={download} downloading={busy} disabled={!cv} />
      {!cv && <p className="text-xs text-muted-foreground">Sube tu CV para descargarlo con este diseño.</p>}
    </div>
  )
}
