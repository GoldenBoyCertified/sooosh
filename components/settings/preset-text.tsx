import { Badge } from "@/components/ui/badge"
import { DEFAULT_PRESET_ID, type DesignPreset } from "@/lib/ats/design"

/** Título + etiqueta («Por defecto» en el diseño de siempre) + descripción de un diseño: es el MISMO texto en la tarjeta de Ajustes y en las del panel de vista previa. */
export function PresetText({ preset }: { preset: DesignPreset }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {preset.name}
        {preset.id === DEFAULT_PRESET_ID && <Badge variant="secondary">Por defecto</Badge>}
      </span>
      <span className="text-xs text-muted-foreground">{preset.description}</span>
    </span>
  )
}
