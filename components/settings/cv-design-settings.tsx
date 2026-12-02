"use client"

import { RotateCcwIcon } from "lucide-react"
import { SettingSelect, type SettingOption } from "@/components/setting-select"
import { SettingsSection } from "@/components/settings/settings-section"
import { Button } from "@/components/ui/button"
import { DEFAULT_DESIGN, type AtsDesign } from "@/lib/ats/design"
import { resetDesign, setDesign, useAtsDesign } from "@/lib/ats/design-store"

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
]

/**
 * «Diseño de tus CV» (1-dic-2026): se elige UNA vez aquí y se aplica al PDF y al Word de todos los CV que genera la app (ATS, adaptado a una oferta, versión guardada). Cada opción se queda dentro de lo que
 * aceptan las reglas ATS (una prueba recorre las combinaciones extremas), y se guarda en este navegador al elegir.
 */
export function CvDesignSettings() {
  const d = useAtsDesign()
  const isDefault = (Object.keys(DEFAULT_DESIGN) as (keyof AtsDesign)[]).every((k) => d[k] === DEFAULT_DESIGN[k])
  const set = <K extends keyof AtsDesign>(key: K, parse: (v: string) => AtsDesign[K]) => (v: string) => setDesign({ [key]: parse(v) } as Partial<AtsDesign>)
  return (
    <SettingsSection id="diseno-cv" title="Diseño de tus CV" description="Se elige una vez y se aplica al PDF y al Word de todos tus CV. Cada opción mantiene el formato que piden los lectores de ATS.">
      <div className="flex flex-col gap-2">
        <SettingSelect label="Fuente" options={FONT} value={d.font} onValueChange={set("font", (v) => v as AtsDesign["font"])} />
        <SettingSelect label="Tamaño del texto" options={SIZE} value={String(d.bodyPt)} onValueChange={set("bodyPt", (v) => Number(v) as AtsDesign["bodyPt"])} />
        <SettingSelect label="Interlineado" options={LINE} value={String(d.lineHeight)} onValueChange={set("lineHeight", (v) => Number(v) as AtsDesign["lineHeight"])} />
        <SettingSelect label="Márgenes" options={MARGIN} value={String(d.marginMm)} onValueChange={set("marginMm", (v) => Number(v) as AtsDesign["marginMm"])} />
        <SettingSelect label="Espacio entre secciones" options={GAP} value={d.sectionGap} onValueChange={set("sectionGap", (v) => v as AtsDesign["sectionGap"])} />
        <SettingSelect label="Títulos de sección" options={HEADINGS} value={d.headings} onValueChange={set("headings", (v) => v as AtsDesign["headings"])} />
        <SettingSelect label="Viñetas" options={BULLET} value={d.bullet} onValueChange={set("bullet", (v) => v as AtsDesign["bullet"])} />
        <SettingSelect label="Tamaño de hoja" options={PAPER} value={d.paper} onValueChange={set("paper", (v) => v as AtsDesign["paper"])} />
      </div>
      <Button type="button" variant="outline" className="self-start" disabled={isDefault} onClick={resetDesign}>
        <RotateCcwIcon data-icon="inline-start" aria-hidden />
        Volver al diseño de siempre
      </Button>
      <p className="text-xs text-muted-foreground">Si una combinación alarga tu CV a más de 2 páginas, las reglas ATS lo marcan al generarlo: prueba con un texto más pequeño o márgenes menores.</p>
    </SettingsSection>
  )
}
