"use client"

import { useEffect, useRef, useState } from "react"
import { EyeIcon } from "lucide-react"
import { PdfCanvas } from "@/components/settings/pdf-canvas"
import { PresetText } from "@/components/settings/preset-text"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Spinner } from "@/components/ui/spinner"
import { designPresetsClient, type DesignPreview } from "@/lib/ats/client"
import { DESIGN_PRESETS, applyPreset, matchPreset } from "@/lib/ats/design"
import { getDesign, setDesign, useAtsDesign } from "@/lib/ats/design-store"
import { cvStamp } from "@/lib/ats/local-version"
import { useSearchProfile } from "@/lib/profile/search-profile"
import { cn } from "@/lib/utils"

/**
 * UN botón «Vista previa» (Juan, 2-dic-2026) en lugar de la lista de tarjetas: abre un panel pegado al borde inferior, a todo el ancho, con un carrusel horizontal de hojas. Cada hoja lleva por dentro
 * lo que antes tenía cada tarjeta (botón de opción, título, etiqueta «Por defecto» y descripción) y, debajo, el PDF real de ese diseño con tu CV (o uno de ejemplo). Elegir una hoja elige el diseño.
 * Las hojas se piden juntas (un solo Chromium) y se guardan mientras no cambie el tamaño de hoja, el pie, «no partir puestos» ni el CV.
 */
type SetState = { key: string; byId: Record<string, DesignPreview>; sample: boolean }

export function CvPreviewDrawer() {
  const [open, setOpen] = useState(false)
  const design = useAtsDesign()
  const cv = useSearchProfile()?.cv ?? null
  const who = cv ? cvStamp(cv) : "ejemplo"
  const setKey = JSON.stringify([design.paper, design.footer, design.keepTogether, who])
  const current = matchPreset(design)
  const [set, setSet] = useState<SetState | null>(null)
  const [error, setError] = useState("")
  const track = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || set?.key === setKey) return
    const ctl = new AbortController()
    designPresetsClient(cv, ctl.signal)
      .then((r) => !ctl.signal.aborted && (setSet({ key: setKey, byId: r.byId, sample: r.sample }), setError("")))
      .catch((e: Error) => !ctl.signal.aborted && e.name !== "AbortError" && setError(e.message))
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide al abrir o al cambiar la llave
  }, [open, setKey])

  // Al abrir, el carrusel se centra en la hoja del diseño elegido.
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => track.current?.querySelector<HTMLElement>("[data-selected=true]")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }), 350)
    return () => clearTimeout(t)
  }, [open])

  const ready = set?.key === setKey ? set : null
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Drawer open={open} onOpenChange={setOpen} swipeDirection="down">
        <DrawerTrigger render={<Button type="button" variant="outline" />}>
          <EyeIcon data-icon="inline-start" aria-hidden />
          Vista previa
        </DrawerTrigger>
        <DrawerContent>
          <div className="flex min-h-0 flex-col gap-6 overflow-hidden py-4">
            <DrawerHeader className="flex flex-col gap-1 p-0 px-4">
              <DrawerTitle>Elige un diseño</DrawerTitle>
              <DrawerDescription>
                Desliza para ver cada diseño y toca el que quieras. {ready && (ready.sample || !cv) ? "Se ven con un CV de ejemplo: sube el tuyo para verlos con tus datos." : "Se ven con tu CV."}
              </DrawerDescription>
            </DrawerHeader>
            {error ? (
              <p role="alert" className="px-4 text-sm text-destructive">
                {error}
              </p>
            ) : (
              <RadioGroup
                ref={track}
                value={current?.id ?? ""}
                onValueChange={(id) => {
                  const p = DESIGN_PRESETS.find((x) => x.id === id)
                  if (p) setDesign(applyPreset(getDesign(), p))
                }}
                aria-label="Diseño de los CV"
                className="flex snap-x snap-mandatory flex-row gap-3 overflow-x-auto px-4 pb-2"
              >
                {DESIGN_PRESETS.map((p) => {
                  const entry = ready?.byId[p.id]
                  const selected = current?.id === p.id
                  return (
                    <label key={p.id} data-selected={selected} className={cn("flex aspect-5/7 w-56 shrink-0 cursor-pointer snap-center flex-col gap-3 overflow-hidden rounded-xl border bg-card p-3 transition-colors", selected ? "border-primary" : "border-border")}>
                      <span className="flex items-start gap-3">
                        <RadioGroupItem value={p.id} aria-label={p.name} className="mt-0.5" />
                        <PresetText preset={p} />
                      </span>
                      <span className="min-h-0 flex-1 overflow-hidden rounded-md border bg-muted">{entry ? <PdfCanvas bytes={entry.bytes} quality={2} label={`Hoja del diseño ${p.name}`} /> : <span className="flex h-full min-h-11 items-center justify-center"><Spinner /></span>}</span>
                    </label>
                  )
                })}
              </RadioGroup>
            )}
          </div>
        </DrawerContent>
      </Drawer>
      <p className="text-xs text-muted-foreground">Diseño actual: {current?.name ?? "Personalizado"}</p>
    </div>
  )
}
