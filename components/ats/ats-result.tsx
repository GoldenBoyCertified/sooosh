"use client"

import { Button } from "@/components/ui/button"
import type { AtsNotes } from "@/lib/ats/saved"

const NO_SUMMARY = "Tu CV no traía resumen y no se pudo redactar uno sin inventar datos: esa sección no aparece."

/**
 * Avisos de la versión ATS ya generada (p. ej. «tu resumen era más largo…») y, si la verificación falló, el reintento. Lo demás salió de aquí a pedido de Juan (30-nov-2026): la lista de
 * verificación por grupos, el bloque de lectura del ATS y los consejos ya no se muestran; el porcentaje y el aviso van en el título, los archivos en la tarjeta del CV y los cambios en «Lo que cambiamos».
 * Sirve igual para una versión recién generada que para la guardada en la cuenta (`notes` sale de cualquiera de las dos).
 */
export function AtsResult({ notes, onReverify }: { notes: AtsNotes | null; /** solo si la verificación falló: reintentarla */ onReverify?: () => void }) {
  if (!notes) return null
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">Tu versión ATS está lista</p>
      {notes.summary && <p className="text-xs text-muted-foreground">El resumen lo propuso la IA local a partir de tu CV: revísalo antes de enviarlo.</p>}
      {!notes.summary && !notes.summaryFromCv && notes.summaryReason && <p className="text-xs text-muted-foreground">{NO_SUMMARY}</p>}
      {notes.warnings.map((w) => (
        <p key={w} className="text-xs text-muted-foreground">
          {w}
        </p>
      ))}
      {onReverify && (
        <Button className="self-start" variant="outline" onClick={onReverify}>
          Verificar de nuevo
        </Button>
      )}
    </div>
  )
}
