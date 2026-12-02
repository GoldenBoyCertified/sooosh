"use client"

import { useEffect, useRef, useState } from "react"
import { SwatchBookIcon } from "lucide-react"
import { PresetText } from "@/components/settings/preset-text"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { DESIGN_PRESETS, applyPreset, matchPreset } from "@/lib/ats/design"
import { getDesign, setDesign, useAtsDesign } from "@/lib/ats/design-store"
import { cn } from "@/lib/utils"

/**
 * «Elegir diseño» (Juan, 2-dic-2026): un panel pegado al borde inferior, a todo el ancho, con un carrusel horizontal de tarjetas (botón de opción, título, «Por defecto» y descripción). SIN miniaturas:
 * ver el CV con el diseño es otro botón («Vista previa», `CvPreviewDrawer`). Elegir una tarjeta elige el diseño.
 */
export function DesignPickerDrawer() {
  const [open, setOpen] = useState(false)
  const design = useAtsDesign()
  const current = matchPreset(design)
  const track = useRef<HTMLDivElement>(null)

  // Al abrir, el carrusel se centra en la tarjeta del diseño elegido.
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => track.current?.querySelector<HTMLElement>("[data-selected=true]")?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }), 350)
    return () => clearTimeout(t)
  }, [open])

  return (
    <Drawer open={open} onOpenChange={setOpen} swipeDirection="down">
      <DrawerTrigger render={<Button type="button" variant="outline" />}>
        <SwatchBookIcon data-icon="inline-start" aria-hidden />
        Elegir diseño
      </DrawerTrigger>
      <DrawerContent>
        <div className="flex min-h-0 flex-col gap-6 overflow-hidden py-4">
          <DrawerHeader className="flex flex-col gap-1 p-0 px-4">
            <DrawerTitle>Elige un diseño</DrawerTitle>
            <DrawerDescription>Desliza para ver cada diseño y toca el que quieras. Para verlo con tu CV, usa «Vista previa».</DrawerDescription>
          </DrawerHeader>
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
              const selected = current?.id === p.id
              return (
                <label key={p.id} data-selected={selected} className={cn("flex min-h-11 w-64 shrink-0 cursor-pointer snap-center items-start gap-3 rounded-xl border bg-card p-3 transition-colors", selected ? "border-primary" : "border-border")}>
                  <RadioGroupItem value={p.id} aria-label={p.name} className="mt-0.5" />
                  <PresetText preset={p} />
                </label>
              )
            })}
          </RadioGroup>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
