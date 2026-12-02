"use client"

import { RotateCcwIcon } from "lucide-react"
import { SettingSelect, type SettingOption } from "@/components/setting-select"
import { CvPreview } from "@/components/settings/cv-preview"
import { SettingsSection } from "@/components/settings/settings-section"
import { Badge } from "@/components/ui/badge"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Button } from "@/components/ui/button"
import { DEFAULT_DESIGN, DEFAULT_PRESET_ID, DESIGN_PRESETS, applyPreset, matchPreset, type AtsDesign } from "@/lib/ats/design"
import { useEffect } from "react"
import { getDesign, rememberCountry, resetDesign, setDesign, setPaperAuto, useAtsDesign, usePaperAuto } from "@/lib/ats/design-store"

const FONT: SettingOption[] = [
  { value: "Arial", label: "Arial", hint: "Sin serifas, la más compatible con los lectores de ATS. La de siempre." },
  { value: "Times New Roman", label: "Times New Roman", hint: "Con serifas, clásica y compacta." },
  { value: "Georgia", label: "Georgia", hint: "Con serifas, cómoda de leer; algo más ancha." },
]
const SIZE: SettingOption[] = [
  { value: "10", label: "10 pt", hint: "Compacto: cabe más en la página. Es el mínimo recomendado." },
  { value: "10.5", label: "10,5 pt", hint: "El de siempre." },
  { value: "11", label: "11 pt", hint: "Cómodo de leer." },
  { value: "12", label: "12 pt", hint: "Amplio: ocupa más páginas." },
]
const LINE: SettingOption[] = [
  { value: "1.2", label: "1,2", hint: "Ajustado: el mínimo de lectura cómoda." },
  { value: "1.35", label: "1,35", hint: "Estándar. El de siempre." },
  { value: "1.45", label: "1,45", hint: "Amplio: el máximo recomendado." },
]
const MARGIN: SettingOption[] = [
  { value: "15", label: "1,5 cm", hint: "Más contenido por página." },
  { value: "20", label: "2 cm", hint: "El de siempre." },
  { value: "25", label: "2,5 cm", hint: "Más aire en los bordes." },
]
const GAP: SettingOption[] = [
  { value: "compact", label: "Compacto", hint: "Poco espacio antes de cada título de sección." },
  { value: "normal", label: "Normal", hint: "El de siempre." },
  { value: "airy", label: "Amplio", hint: "Mucho espacio entre secciones." },
]
const HEADINGS: SettingOption[] = [
  { value: "bold", label: "Negrita", hint: "«Experiencia laboral». El de siempre." },
  { value: "upper", label: "Mayúsculas", hint: "«EXPERIENCIA LABORAL», en negrita." },
]
const BULLET: SettingOption[] = [
  { value: "•", label: "Punto «•»", hint: "La viñeta de siempre." },
  { value: "–", label: "Guion «–»", hint: "Más sobria." },
]
const PAPER: SettingOption[] = [
  { value: "A4", label: "A4", hint: "210 × 297 mm. El de siempre." },
  { value: "Letter", label: "Carta", hint: "216 × 279 mm. Úsalo si te lo piden así." },
  { value: "auto", label: "Según tu país", hint: "Carta en los países donde es el tamaño principal (México, Colombia, Chile y otros); A4 en el resto." },
]
const PAGES: SettingOption[] = [
  { value: "auto", label: "Las que haga falta", hint: "Tantas hojas como pida el contenido. Lo recomendado es 2 como máximo." },
  { value: "one", label: "Una sola", hint: "Compacta el diseño, sin salirse de lo que aceptan los ATS. Si no cabe, te lo decimos." },
  { value: "two", label: "Hasta dos", hint: "Compacta el diseño solo si pasa de dos hojas." },
]
const KEEP: SettingOption[] = [
  { value: "no", label: "No", hint: "El texto fluye de una hoja a la siguiente." },
  { value: "yes", label: "Sí", hint: "Cada puesto se queda entero en una hoja; puede dejar espacio en blanco al final." },
]
const FOOTER: SettingOption[] = [
  { value: "none", label: "Ninguno", hint: "Lo más seguro: algunos lectores de ATS leen el pie como parte del texto." },
  { value: "pages", label: "Página X de Y", hint: "Número de hoja centrado abajo, útil si imprimes el CV." },
]

/**
 * «Diseño de tus CV» (1-dic-2026): se elige UNA vez aquí y se aplica al PDF y al Word de todos los CV que genera la app (ATS, adaptado a una oferta, versión guardada). Cada opción se queda dentro de lo que
 * aceptan las reglas ATS (una prueba recorre las combinaciones extremas), y se guarda en este navegador al elegir.
 */
export function CvDesignSettings({ country }: { /** país de la persona (de su perfil), para el tamaño de hoja automático */ country?: string }) {
  const d = useAtsDesign()
  const auto = usePaperAuto()
  useEffect(() => {
    if (country) rememberCountry(country)
  }, [country])
  const isDefault = (Object.keys(DEFAULT_DESIGN) as (keyof AtsDesign)[]).every((k) => d[k] === DEFAULT_DESIGN[k])
  const set = <K extends keyof AtsDesign>(key: K, parse: (v: string) => AtsDesign[K]) => (v: string) => setDesign({ [key]: parse(v) } as Partial<AtsDesign>)
  const current = matchPreset(d)
  return (
    <SettingsSection id="diseno-cv" title="Diseño de tus CV" description="Se elige una vez y se aplica al PDF y al Word de todos tus CV. Cada opción mantiene el formato que piden los lectores de ATS.">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Elige un diseño</legend>
        <RadioGroup value={current?.id ?? "custom"} onValueChange={(id) => { const p = DESIGN_PRESETS.find((x) => x.id === id); if (p) setDesign(applyPreset(getDesign(), p)) }} aria-label="Diseño de los CV">
          {DESIGN_PRESETS.map((p) => (
            <label key={p.id} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ${current?.id === p.id ? "border-primary" : ""}`}>
              <RadioGroupItem value={p.id} aria-label={p.name} className="mt-0.5" />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {p.name}
                  {p.id === DEFAULT_PRESET_ID && <Badge variant="secondary">Por defecto</Badge>}
                </span>
                <span className="text-xs text-muted-foreground">{p.description}</span>
              </span>
            </label>
          ))}
          <label className={`flex min-h-11 items-start gap-3 rounded-xl border p-3 ${current ? "opacity-60" : "border-primary"}`}>
            <RadioGroupItem value="custom" aria-label="Personalizado" disabled className="mt-0.5" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-medium">Personalizado</span>
              <span className="text-xs text-muted-foreground">Se marca solo cuando ajustas algo a mano, abajo.</span>
            </span>
          </label>
        </RadioGroup>
      </fieldset>
      <CvPreview />
      <div className="flex flex-col gap-2">
        <SettingSelect label="Fuente" options={FONT} value={d.font} onValueChange={set("font", (v) => v as AtsDesign["font"])} />
        <SettingSelect label="Tamaño del texto" options={SIZE} value={String(d.bodyPt)} onValueChange={set("bodyPt", (v) => Number(v) as AtsDesign["bodyPt"])} />
        <SettingSelect label="Interlineado" options={LINE} value={String(d.lineHeight)} onValueChange={set("lineHeight", (v) => Number(v) as AtsDesign["lineHeight"])} />
        <SettingSelect label="Márgenes" options={MARGIN} value={String(d.marginMm)} onValueChange={set("marginMm", (v) => Number(v) as AtsDesign["marginMm"])} />
        <SettingSelect label="Espacio entre secciones" options={GAP} value={d.sectionGap} onValueChange={set("sectionGap", (v) => v as AtsDesign["sectionGap"])} />
        <SettingSelect label="Títulos de sección" options={HEADINGS} value={d.headings} onValueChange={set("headings", (v) => v as AtsDesign["headings"])} />
        <SettingSelect label="Viñetas" options={BULLET} value={d.bullet} onValueChange={set("bullet", (v) => v as AtsDesign["bullet"])} />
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
        <SettingSelect label="Número de hojas" options={PAGES} value={d.pages} onValueChange={set("pages", (v) => v as AtsDesign["pages"])} />
        <SettingSelect label="No partir un puesto entre hojas" options={KEEP} value={d.keepTogether ? "yes" : "no"} onValueChange={set("keepTogether", (v) => v === "yes")} />
        <SettingSelect label="Pie de página" options={FOOTER} value={d.footer} onValueChange={set("footer", (v) => v as AtsDesign["footer"])} />
      </div>
      <Button type="button" variant="outline" className="self-start" disabled={isDefault} onClick={resetDesign}>
        <RotateCcwIcon data-icon="inline-start" aria-hidden />
        Volver al diseño de siempre
      </Button>
      <p className="text-xs text-muted-foreground">Con «Una sola» o «Hasta dos», si el CV no cabe ni con el diseño más compacto permitido, se avisa al generarlo.</p>
    </SettingsSection>
  )
}
