"use client"

import { useEffect, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon } from "lucide-react"
import { PdfCanvas } from "@/components/settings/pdf-canvas"
import { PresetText } from "@/components/settings/preset-text"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { designPresetsClient, designPreviewClient, type DesignPreview } from "@/lib/ats/client"
import { DESIGN_PRESETS, applyPreset, matchPreset } from "@/lib/ats/design"
import { getDesign, setDesign, useAtsDesign } from "@/lib/ats/design-store"
import { cvStamp } from "@/lib/ats/local-version"
import { cn } from "@/lib/utils"
import { useSearchProfile } from "@/lib/profile/search-profile"

/**
 * UN botón «Vista previa» (1-dic-2026) que abre un panel centrado: a la izquierda, los diseños como hojas A4 en lista vertical (cada una es el PDF real, en miniatura, con tu CV o uno de ejemplo); a la derecha, la hoja
 * grande del diseño elegido, dibujada en vectorial a la máxima resolución, con navegación entre hojas. Elegir una miniatura elige ese diseño. Las miniaturas se piden juntas (un solo Chromium) y se guardan mientras no cambie
 * el tamaño de hoja, el pie ni el CV; si la persona ajustó algo a mano («Personalizado»), la hoja grande es el PDF de ese diseño exacto.
 */
type SetState = { key: string; byId: Record<string, DesignPreview>; sample: boolean }

export function CvPreviewDialog() {
  const [open, setOpen] = useState(false)
  const design = useAtsDesign()
  const cv = useSearchProfile()?.cv ?? null
  const who = cv ? cvStamp(cv) : "ejemplo"
  const setKey = JSON.stringify([design.paper, design.footer, design.keepTogether, who])
  const current = matchPreset(design)
  const customKey = JSON.stringify([design, who])
  const [set, setSet] = useState<SetState | null>(null)
  const [custom, setCustom] = useState<{ key: string; preview: DesignPreview } | null>(null)
  const [error, setError] = useState("")
  const [pg, setPg] = useState<{ id: string; n: number }>({ id: "", n: 1 })

  // Las miniaturas de todos los diseños, en una sola petición, al abrir (y si cambia la hoja, el pie o el CV).
  useEffect(() => {
    if (!open || set?.key === setKey) return
    const ctl = new AbortController()
    designPresetsClient(cv, ctl.signal)
      .then((r) => !ctl.signal.aborted && (setSet({ key: setKey, byId: r.byId, sample: r.sample }), setError("")))
      .catch((e: Error) => !ctl.signal.aborted && e.name !== "AbortError" && setError(e.message))
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide al abrir o al cambiar la llave
  }, [open, setKey])

  // Con un diseño ajustado a mano, la hoja grande es el PDF de ESE diseño.
  useEffect(() => {
    if (!open || current || custom?.key === customKey) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      designPreviewClient(cv, ctl.signal)
        .then((preview) => !ctl.signal.aborted && setCustom({ key: customKey, preview }))
        .catch(() => {})
    }, 300)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, current?.id, customKey])

  const big: DesignPreview | undefined = current ? (set?.key === setKey ? set.byId[current.id] : undefined) : custom?.key === customKey ? custom.preview : undefined
  const bigId = current?.id ?? "custom"
  const page = pg.id === bigId ? Math.min(pg.n, big?.pages ?? 1) : 1
  const pages = big?.pages ?? 1
  const go = (n: number) => setPg({ id: bigId, n: Math.min(Math.max(1, n), pages) })
  const loadingSet = open && !error && set?.key !== setKey

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" className="self-start" />}>
        <EyeIcon data-icon="inline-start" aria-hidden />
        Vista previa
      </DialogTrigger>
      <DialogContent className="flex h-4/5 flex-col gap-3 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Vista previa de tu CV</DialogTitle>
          <DialogDescription>Elige un diseño a la izquierda y mira a la derecha la hoja tal como se descarga. {set?.sample === true || (!cv && set) ? "Se ve con un CV de ejemplo: sube el tuyo para verlo con tus datos." : "Se ve con tu CV."}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row">
            <div role="radiogroup" aria-label="Diseños" className="flex max-h-2/5 shrink-0 flex-col gap-2 overflow-y-auto md:max-h-none md:w-80">
              {DESIGN_PRESETS.map((p) => {
                const entry = set?.key === setKey ? set.byId[p.id] : undefined
                const selected = current?.id === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={p.name}
                    onClick={() => setDesign(applyPreset(getDesign(), p))}
                    className={cn("flex w-full min-w-0 items-start gap-3 rounded-xl border p-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50", selected && "border-primary")}
                  >
                    {/* La hoja en miniatura, sin relleno alrededor: es el PDF real pegado a su borde. */}
                    <span className="block w-12 shrink-0 overflow-hidden rounded-xs border">
                      {entry ? <PdfCanvas bytes={entry.bytes} quality={2} label={`Hoja del diseño ${p.name}`} /> : <span className="block aspect-5/7 w-full bg-muted" />}
                    </span>
                    <PresetText preset={p} />
                  </button>
                )
              })}
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
              <div className="min-h-0 flex-1 overflow-auto rounded-xl border bg-muted p-2">
                {big ? <PdfCanvas bytes={big.bytes} page={page} quality={3} label={`Hoja ${page} de ${pages} del CV`} className="mx-auto w-full" /> : <p className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground"><Spinner /> {loadingSet || !current ? "Preparando la vista previa…" : "Preparando la hoja…"}</p>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <Button type="button" variant="ghost" size="icon" aria-label="Hoja anterior" disabled={page <= 1} onClick={() => go(page - 1)}>
                    <ChevronLeftIcon />
                  </Button>
                  <span className="text-xs text-muted-foreground" aria-live="polite">
                    Hoja {page} de {pages}
                  </span>
                  <Button type="button" variant="ghost" size="icon" aria-label="Hoja siguiente" disabled={page >= pages} onClick={() => go(page + 1)}>
                    <ChevronRightIcon />
                  </Button>
                </div>
                {big?.layout && big.layout.target !== "auto" && (
                  <p className="text-xs text-muted-foreground">{big.layout.fitted ? (big.layout.compacted ? "Compactado para que quepa." : "Cabe con tu diseño.") : `No cabe en ${big.layout.target === "one" ? "una hoja" : "dos"}: quedó en ${big.layout.pages}.`}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
