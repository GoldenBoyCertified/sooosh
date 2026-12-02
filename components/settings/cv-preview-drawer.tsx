"use client"

import { useEffect, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon } from "lucide-react"
import { DownloadButton } from "@/components/ats/download-button"
import { FloatingDrawerContent } from "@/components/jobs/floating-drawer"
import { PdfCanvas } from "@/components/settings/pdf-canvas"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerClose, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { Spinner } from "@/components/ui/spinner"
import { designPreviewClient, saveBlob, type DesignPreview } from "@/lib/ats/client"
import { useAtsDesign } from "@/lib/ats/design-store"
import { ATS_FORMAT_OPTIONS, type AtsFormat } from "@/lib/ats/files"
import { cvStamp } from "@/lib/ats/local-version"
import { useSearchProfile } from "@/lib/profile/search-profile"

/**
 * «Vista previa» (Juan, 2-dic-2026): un panel lateral derecho con la hoja grande del diseño actual (el PDF real, dibujado en vectorial a la máxima resolución, con tu CV o uno de ejemplo) y dos botones fijos
 * abajo: «Cerrar» y «Descargar» (PDF o Word, el mismo botón con chevron de la versión ATS). Con el CV de ejemplo no se descarga: no es de la persona. Espaciado de drawer: 24 px entre bloques, 8 px dentro de uno.
 */
export function CvPreviewDrawer() {
  const [open, setOpen] = useState(false)
  const design = useAtsDesign()
  const cv = useSearchProfile()?.cv ?? null
  const key = JSON.stringify([design, cv ? cvStamp(cv) : "ejemplo"])
  const [shown, setShown] = useState<{ key: string; preview: DesignPreview } | null>(null)
  const [error, setError] = useState("")
  const [page, setPage] = useState(1)
  const [format, setFormat] = useState<AtsFormat>("pdf")

  // Se pide al abrir y cada vez que cambia el diseño o el CV (con una pausa corta para no pedir en cada clic).
  useEffect(() => {
    if (!open || shown?.key === key) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      designPreviewClient(cv, ctl.signal)
        .then((preview) => !ctl.signal.aborted && (setShown({ key, preview }), setError("")))
        .catch((e: Error) => !ctl.signal.aborted && e.name !== "AbortError" && setError(e.message))
    }, 200)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide al abrir o al cambiar la llave
  }, [open, key])

  const preview = shown?.key === key ? shown.preview : null
  const pages = preview?.pages ?? 1
  const at = Math.min(page, pages)
  const label = ATS_FORMAT_OPTIONS.find((o) => o.value === format)!.label
  const download = () => {
    if (!preview || preview.sample) return
    const f = format === "pdf" ? preview.pdf : preview.docx
    saveBlob(f.blob, f.name)
  }

  return (
    <Drawer open={open} onOpenChange={setOpen} swipeDirection="right">
      <DrawerTrigger render={<Button type="button" variant="outline" />}>
        <EyeIcon data-icon="inline-start" aria-hidden />
        Vista previa
      </DrawerTrigger>
      <FloatingDrawerContent className="sm:max-w-3xl">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-6 overflow-y-auto p-4">
            {/* Sin título ni descripción a la vista (Juan, 2-dic-2026): la hoja ocupa el panel y va centrada; el lector de pantalla sí los tiene. */}
            <DrawerHeader className="sr-only">
              <DrawerTitle>Vista previa de tu CV</DrawerTitle>
              <DrawerDescription>Así se ve tu CV con el diseño actual. Es el mismo archivo que se descarga.</DrawerDescription>
            </DrawerHeader>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : preview ? (
              <div className="mx-auto flex w-full flex-col gap-2">
                <PdfCanvas bytes={preview.bytes} page={at} quality={3} label={`Hoja ${at} de ${pages} del CV`} className="overflow-hidden rounded-lg border bg-muted" />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" aria-label="Hoja anterior" disabled={at <= 1} onClick={() => setPage(at - 1)}>
                      <ChevronLeftIcon />
                    </Button>
                    <span className="text-xs text-muted-foreground" aria-live="polite">
                      Hoja {at} de {pages}
                    </span>
                    <Button type="button" variant="ghost" size="icon" aria-label="Hoja siguiente" disabled={at >= pages} onClick={() => setPage(at + 1)}>
                      <ChevronRightIcon />
                    </Button>
                  </div>
                  {preview.layout && preview.layout.target !== "auto" && (
                    <p className="min-w-0 truncate text-xs text-muted-foreground">{preview.layout.fitted ? (preview.layout.compacted ? "Compactado para que quepa." : "Cabe con tu diseño.") : `No cabe en ${preview.layout.target === "one" ? "una hoja" : "dos"}: quedó en ${preview.layout.pages}.`}</p>
                  )}
                </div>
                {(preview.sample || !cv) && <p className="text-xs text-muted-foreground">CV de ejemplo: sube el tuyo para verlo con tus datos y descargarlo.</p>}
              </div>
            ) : (
              <p className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Preparando la vista previa…
              </p>
            )}
          </div>
          <DrawerFooter className="flex flex-row items-center justify-between gap-2 border-t border-border/40 p-4">
            <DrawerClose render={<Button type="button" variant="outline" />}>Cerrar</DrawerClose>
            <DownloadButton format={format} label={label} onFormatChange={setFormat} onDownload={download} downloading={!preview} disabled={!preview || preview.sample} />
          </DrawerFooter>
        </div>
      </FloatingDrawerContent>
    </Drawer>
  )
}
