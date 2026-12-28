import { GhostIcon } from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import type { GhostAssessment } from "@/lib/jobs/ghost"

/** Aviso en el detalle de una oferta con señales de «fantasma»: dice QUÉ se midió (nunca acusa sin mostrar la razón) y qué hacer. */
export function GhostNote({ ghost }: { ghost?: GhostAssessment }) {
  if (!ghost || ghost.level === "none") return null
  return (
    <Alert variant={ghost.level === "probable" ? "destructive" : "default"}>
      <GhostIcon aria-hidden />
      <AlertTitle>{ghost.level === "probable" ? "Probable oferta fantasma" : "Posible oferta fantasma"}</AlertTitle>
      <AlertDescription className="flex flex-col gap-2">
        <ul className="flex flex-col gap-1">
          {ghost.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p>Puedes postularte, pero no inviertas horas adaptando tu CV hasta confirmar que sigue abierta.</p>
      </AlertDescription>
    </Alert>
  )
}
