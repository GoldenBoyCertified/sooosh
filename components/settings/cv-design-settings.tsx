"use client"

import { useEffect } from "react"
import { DesignDownload } from "@/components/settings/design-download"
import { DesignStudio } from "@/components/settings/design-studio"
import { SettingsSection } from "@/components/settings/settings-section"
import { matchPreset } from "@/lib/ats/design"
import { rememberCountry, useAtsDesign } from "@/lib/ats/design-store"

/**
 * «Diseño de tus CV» (1-dic-2026): se elige UNA vez aquí y se aplica al PDF y al Word de todos los CV que genera la app (ATS, adaptado a una oferta, versión guardada). Cada opción se queda dentro de lo que
 * aceptan las reglas ATS (una prueba recorre las combinaciones extremas), y se guarda en este navegador al elegir.
 */
export function CvDesignSettings({ country }: { /** país de la persona (de su perfil), para el tamaño de hoja automático */ country?: string }) {
  const d = useAtsDesign()
  useEffect(() => {
    if (country) rememberCountry(country)
  }, [country])
  const current = matchPreset(d)
  return (
    <SettingsSection id="diseno-cv" title="Diseño de tus CV" description="Se elige una vez y se aplica al PDF y al Word de todos tus CV. Cada opción mantiene el formato que piden los lectores de ATS.">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <DesignStudio />
        <DesignDownload />
      </div>
      <p className="text-xs text-muted-foreground">Diseño actual: {current?.name ?? "Personalizado"}</p>
    </SettingsSection>
  )
}
