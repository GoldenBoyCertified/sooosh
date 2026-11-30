"use client"

import { Button } from "@/components/ui/button"
import type { AtsPhase } from "@/components/ats/use-ats-generation"

/**
 * Avisos de la versión ATS ya generada (p. ej. «tu resumen era más largo…») y, si la verificación falló, el reintento. Lo demás salió de aquí a pedido de Juan (30-nov-2026): la lista de
 * verificación por grupos, el bloque de lectura del ATS y los consejos ya no se muestran; el porcentaje y el aviso van en el título, los archivos en la tarjeta del CV y los cambios en «Lo que cambiamos».
 */
export function AtsResult({ phase, onReverify }: { phase: AtsPhase; onReverify: () => void }) {
  if (phase.k !== "ready" && phase.k !== "verified") return null
  const bundle = phase.bundle
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Tu versión ATS está lista</p>
      {bundle.summary && <p className="text-xs text-muted-foreground">El resumen lo propuso la IA local a partir de tu CV: revísalo antes de enviarlo.</p>}
      {!bundle.summary && !bundle.summaryFromCv && bundle.summaryReason && <p className="text-xs text-muted-foreground">{NO_SUMMARY}</p>}
      {bundle.warnings.map((w) => (
        <p key={w} className="text-xs text-muted-foreground">
          {w}
        </p>
      ))}
      {phase.k === "ready" && (
        <Button className="self-start" variant="outline" onClick={onReverify}>
          Verificar de nuevo
        </Button>
      )}
    </div>
  )
}

const NO_SUMMARY = "Tu CV no traía resumen y no se pudo redactar uno sin inventar datos: esa sección no aparece."
