"use client"

import { useState } from "react"
import { RotateCcwIcon, SlidersHorizontalIcon } from "lucide-react"
import { SettingSelect, type SettingOption } from "@/components/setting-select"
import { DesignPreviewLayer } from "@/components/settings/design-preview-layer"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { DEFAULT_DESIGN, DESIGN_OPTIONS, DESIGN_PRESETS, FONT_META, applyPreset, matchPreset, type AtsDesign } from "@/lib/ats/design"
import { getDesign, resetDesign, setDesign, setPaperAuto, useAtsDesign, usePaperAuto } from "@/lib/ats/design-store"

const FONT: SettingOption[] = DESIGN_OPTIONS.font.map((f) => ({ value: f, label: f, hint: FONT_META[f].note }))
const SIZE: SettingOption[] = [
  { value: "9", label: "9 pt", hint: "Cabe mucho más; baja la afinidad ATS." },
  { value: "9.5", label: "9,5 pt", hint: "Cabe más; baja la afinidad ATS." },
  { value: "10", label: "10 pt", hint: "Compacto. El mínimo recomendado." },
  { value: "10.5", label: "10,5 pt", hint: "El de siempre." },
  { value: "11", label: "11 pt", hint: "Cómodo de leer." },
  { value: "12", label: "12 pt", hint: "Amplio: ocupa más páginas." },
]
const TITLES: SettingOption[] = [
  { value: "small", label: "Pequeños", hint: "Más discretos." },
  { value: "normal", label: "Normales", hint: "El de siempre." },
  { value: "large", label: "Grandes", hint: "Más destacados." },
]
const ALIGN: SettingOption[] = [
  { value: "left", label: "Izquierda", hint: "El de siempre." },
  { value: "center", label: "Centrado", hint: "Encabezado y títulos centrados." },
]
const WEIGHT: SettingOption[] = [
  { value: "bold", label: "Negrita", hint: "El de siempre." },
  { value: "semibold", label: "Seminegrita", hint: "Solo en Baskerville y PP Neue Montreal." },
]
const INDENT: SettingOption[] = [
  { value: "indent", label: "Con sangría", hint: "La de siempre." },
  { value: "flush", label: "Al borde", hint: "Pegada al margen." },
]
const GROUP: SettingOption[] = [
  { value: "off", label: "Separados", hint: "El de siempre." },
  { value: "on", label: "Agrupados", hint: "La empresa una vez; baja la afinidad ATS." },
]
const ROLE_FORMAT: SettingOption[] = [
  { value: "dash", label: "Cargo — Empresa", hint: "Cargo — Empresa, Ciudad | fechas. El de siempre." },
  { value: "pipes", label: "Una línea con «|»", hint: "Cargo | Empresa | Ciudad | fechas; sin encabezados de grupo." },
  { value: "stacked", label: "Cargo arriba, empresa abajo", hint: "El cargo solo y, debajo, empleador | ciudad | fechas." },
]
const ROLE_DATES: SettingOption[] = [
  { value: "inline", label: "Al final", hint: "Cargo — Empresa | fechas. El de siempre." },
  { value: "above", label: "Arriba", hint: "Fechas en su línea; algunos ATS las esperan al final." },
]
const ROLE_LINE: SettingOption[] = [
  { value: "off", label: "Sin línea", hint: "Solo sangrados." },
  { value: "on", label: "Con línea", hint: "Línea gris clara; baja un poco la afinidad ATS." },
]
const ROLE_DOT: SettingOption[] = [
  { value: "filled", label: "Punto", hint: "Punto relleno." },
  { value: "ring", label: "Anillo", hint: "Círculo hueco." },
  { value: "target", label: "Anillo con centro", hint: "Solo en el PDF." },
  { value: "diamond", label: "Rombo", hint: "Solo en el PDF." },
]
const COMPACT: SettingOption[] = [
  { value: "off", label: "No", hint: "Se respeta tu diseño; solo te avisamos." },
  { value: "on", label: "Sí", hint: "Ajusta el diseño si no cabe." },
]
const LINE: SettingOption[] = [
  { value: "1.2", label: "1,2", hint: "Ajustado." },
  { value: "1.35", label: "1,35", hint: "Estándar. El de siempre." },
  { value: "1.45", label: "1,45", hint: "Amplio." },
]
const MARGIN: SettingOption[] = [
  { value: "13", label: "1,3 cm", hint: "El mínimo seguro para ATS." },
  { value: "15", label: "1,5 cm", hint: "Más contenido." },
  { value: "17.5", label: "1,75 cm", hint: "Algo más de aire." },
  { value: "20", label: "2 cm", hint: "El de siempre." },
  { value: "22.5", label: "2,25 cm", hint: "Más aire." },
  { value: "25", label: "2,5 cm", hint: "El máximo recomendado." },
]
const GAP: SettingOption[] = [
  { value: "compact", label: "Compacto", hint: "Poco espacio." },
  { value: "normal", label: "Normal", hint: "El de siempre." },
  { value: "airy", label: "Amplio", hint: "Mucho espacio." },
]
const HEADINGS: SettingOption[] = [
  { value: "bold", label: "Negrita", hint: "«Experiencia laboral». El de siempre." },
  { value: "upper", label: "Mayúsculas", hint: "También el nombre." },
]
const BULLET: SettingOption[] = [
  { value: "•", label: "Punto «•»", hint: "La viñeta de siempre." },
  { value: "–", label: "Guion «–»", hint: "Más sobria." },
]
const PAPER: SettingOption[] = [
  { value: "A4", label: "A4", hint: "210 × 297 mm. El de siempre." },
  { value: "Letter", label: "Carta", hint: "216 × 279 mm. Úsalo si te lo piden así." },
  { value: "auto", label: "Según tu país", hint: "Carta o A4 según el país." },
]
const PAGES: SettingOption[] = [
  { value: "auto", label: "Las necesarias", hint: "Las que pida el contenido." },
  { value: "one", label: "Una sola", hint: "Compacta; si no cabe, te avisamos." },
  { value: "two", label: "Hasta dos", hint: "Compacta si pasa de dos." },
]
const KEEP: SettingOption[] = [
  { value: "no", label: "No", hint: "El texto fluye de una hoja a la siguiente." },
  { value: "yes", label: "Sí", hint: "Cada puesto entero en una hoja." },
]
const FOOTER: SettingOption[] = [
  { value: "none", label: "Ninguno", hint: "Lo más seguro para ATS." },
  { value: "pages", label: "Página X de Y", hint: "Número de hoja abajo." },
]


/** Los ajustes del diseño del CV agrupados (Diseño, Texto, Títulos, Página): los usan «Personalizar diseño» y la pantalla de resultado ATS. Cada cambio se guarda al instante (y en la cuenta). */
export function DesignControls() {
  const d = useAtsDesign()
  const auto = usePaperAuto()
  const set = <K extends keyof AtsDesign>(key: K, parse: (v: string) => AtsDesign[K]) => (v: string) => setDesign({ [key]: parse(v) } as Partial<AtsDesign>)
  const current = matchPreset(d)
  const presetOptions: SettingOption[] = [...DESIGN_PRESETS.map((p) => ({ value: p.id, label: p.name, hint: p.description })), ...(current ? [] : [{ value: "custom", label: "Personalizado", hint: "Se marca al ajustar a mano." }])]
  return (
    <>
            <div className="flex flex-col gap-2">
              <SettingSelect
                label="Diseño"
                options={presetOptions}
                value={current?.id ?? "custom"}
                onValueChange={(id) => {
                  const p = DESIGN_PRESETS.find((x) => x.id === id)
                  if (p) setDesign(applyPreset(getDesign(), p))
                }}
              />
            </div>
            <Separator />
            <section className="flex flex-col gap-2">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-medium">Texto</h3>
                <p className="text-xs text-muted-foreground">La fuente y el cuerpo del CV.</p>
              </div>
              <SettingSelect label="Fuente" options={FONT} value={d.font} onValueChange={set("font", (v) => v as AtsDesign["font"])} />
              <SettingSelect label="Tamaño del texto" options={SIZE} value={String(d.bodyPt)} onValueChange={set("bodyPt", (v) => Number(v) as AtsDesign["bodyPt"])} />
              <SettingSelect label="Interlineado" options={LINE} value={String(d.lineHeight)} onValueChange={set("lineHeight", (v) => Number(v) as AtsDesign["lineHeight"])} />
              <SettingSelect label="Viñetas" options={BULLET} value={d.bullet} onValueChange={set("bullet", (v) => v as AtsDesign["bullet"])} />
              <SettingSelect label="Cargos de una misma empresa" options={GROUP} value={d.groupRoles} onValueChange={set("groupRoles", (v) => v as AtsDesign["groupRoles"])} />
              <SettingSelect label="Línea de cada puesto" options={ROLE_FORMAT} value={d.roleFormat} onValueChange={set("roleFormat", (v) => v as AtsDesign["roleFormat"])} />
              <SettingSelect label="Fechas de cada puesto" options={ROLE_DATES} value={d.roleDates} onValueChange={set("roleDates", (v) => v as AtsDesign["roleDates"])} />
              <SettingSelect label="Línea vertical de los cargos" options={ROLE_LINE} value={d.roleLine} onValueChange={set("roleLine", (v) => v as AtsDesign["roleLine"])} />
              <SettingSelect label="Estilo del punto de los cargos" options={ROLE_DOT} value={d.roleDot} onValueChange={set("roleDot", (v) => v as AtsDesign["roleDot"])} />
              <SettingSelect label="Sangría de las viñetas" options={INDENT} value={d.bulletIndent} onValueChange={set("bulletIndent", (v) => v as AtsDesign["bulletIndent"])} />
            </section>
            <Separator />
            <section className="flex flex-col gap-2">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-medium">Títulos</h3>
                <p className="text-xs text-muted-foreground">El nombre, los títulos de sección y los puestos.</p>
              </div>
              <SettingSelect label="Tamaño de los títulos" options={TITLES} value={d.titleSize} onValueChange={set("titleSize", (v) => v as AtsDesign["titleSize"])} />
              <SettingSelect label="Grosor de los títulos" options={WEIGHT} value={d.titleWeight} onValueChange={set("titleWeight", (v) => v as AtsDesign["titleWeight"])} />
              <SettingSelect label="Títulos de sección" options={HEADINGS} value={d.headings} onValueChange={set("headings", (v) => v as AtsDesign["headings"])} />
              <SettingSelect label="Alineación del encabezado y los títulos" options={ALIGN} value={d.headerAlign} onValueChange={set("headerAlign", (v) => v as AtsDesign["headerAlign"])} />
            </section>
            <Separator />
            <section className="flex flex-col gap-2">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-medium">Página</h3>
                <p className="text-xs text-muted-foreground">La hoja, los márgenes y cuántas hojas ocupa.</p>
              </div>
              <SettingSelect
          label="Tamaño de hoja"
          options={PAPER}
          value={auto ? "auto" : d.paper}
          onValueChange={(v) => {
            if (v === "auto") setPaperAuto(true)
            else {
              setPaperAuto(false)
              setDesign({ paper: v as AtsDesign["paper"] })
            }
          }}
        />
              <SettingSelect label="Márgenes" options={MARGIN} value={String(d.marginMm)} onValueChange={set("marginMm", (v) => Number(v) as AtsDesign["marginMm"])} />
              <SettingSelect label="Espacio entre secciones" options={GAP} value={d.sectionGap} onValueChange={set("sectionGap", (v) => v as AtsDesign["sectionGap"])} />
              <SettingSelect label="Número de hojas" options={PAGES} value={d.pages} onValueChange={set("pages", (v) => v as AtsDesign["pages"])} />
              <SettingSelect label="Ajustar para que quepan las hojas" options={COMPACT} value={d.compact} onValueChange={set("compact", (v) => v as AtsDesign["compact"])} />
              <SettingSelect label="No partir un puesto entre hojas" options={KEEP} value={d.keepTogether ? "yes" : "no"} onValueChange={set("keepTogether", (v) => v === "yes")} />
              <SettingSelect label="Pie de página" options={FOOTER} value={d.footer} onValueChange={set("footer", (v) => v as AtsDesign["footer"])} />
            </section>
            <p className="text-xs text-muted-foreground">Con «Una sola» o «Hasta dos», si el CV no cabe ni con el diseño más compacto permitido, se avisa al generarlo.</p>
    </>
  )
}

/**
 * «Personalizar diseño» (Juan, 2-dic-2026): un panel a la izquierda, angosto, con TODOS los ajustes del diseño del CV (el diseño listo es un desplegable más), y a su derecha la vista previa EN VIVO (`DesignPreviewLayer`):
 * cada cambio vuelve a dibujar la hoja. La vista previa no es un panel: solo se ve la hoja, sin fondo, borde ni relleno. Todo el panel es transparente salvo la columna de ajustes; lo que queda fuera de ella y de la hoja cierra el panel.
 */
export function DesignStudio() {
  const [open, setOpen] = useState(false)
  const d = useAtsDesign()
  const isDefault = (Object.keys(DEFAULT_DESIGN) as (keyof AtsDesign)[]).every((k) => d[k] === DEFAULT_DESIGN[k])
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button type="button" variant="outline" />}>
        <SlidersHorizontalIcon data-icon="inline-start" aria-hidden />
        Personalizar diseño
      </SheetTrigger>
      <SheetContent side="left" showCloseButton={false} className="pointer-events-none inset-0 h-full max-w-none flex-col gap-0 border-0 p-3 bg-transparent shadow-none data-[side=left]:h-full data-[side=left]:w-full data-[side=left]:border-0 data-[side=left]:sm:max-w-none md:flex-row">
        <div className="pointer-events-auto flex h-1/2 min-h-0 w-full shrink-0 flex-col rounded-2xl border border-border/40 bg-popover/60 backdrop-blur-xl md:h-full md:w-96">
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
            <SheetHeader className="flex flex-col gap-1 p-0">
              <SheetTitle>Personalizar diseño</SheetTitle>
              <SheetDescription>Cada cambio se ve al instante en una hoja de ejemplo (en inglés, no es tu CV). Se aplica al PDF y al Word de todos tus CV.</SheetDescription>
            </SheetHeader>
            <DesignControls />
          </div>
          <SheetFooter className="flex flex-row items-center justify-between gap-2 border-t border-border/40 p-4">
            <Button type="button" variant="outline" disabled={isDefault} onClick={resetDesign}>
              <RotateCcwIcon data-icon="inline-start" aria-hidden />
              Volver al de siempre
            </Button>
            <SheetClose render={<Button type="button" />}>Listo</SheetClose>
          </SheetFooter>
        </div>
        <DesignPreviewLayer open={open} onClose={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  )
}
