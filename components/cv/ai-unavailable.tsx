import { InfoIcon } from "@/components/icons"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

/** Texto único del aviso (el mismo en la pantalla inicial, en «Mi CV» y en el panel del buscador). */
export const AI_UNAVAILABLE = {
  title: "La lectura de CV no está disponible por ahora",
  description: "Estamos habilitándola. Mientras tanto puedes usar el buscador de ofertas, tus alertas y tus ofertas guardadas.",
} as const

/** Aviso previo: se muestra en lugar de pedir el archivo cuando la IA que lee el CV no está disponible. */
export function AiUnavailable({ className }: { className?: string }) {
  return (
    <Alert className={className}>
      <InfoIcon aria-hidden />
      <AlertTitle>{AI_UNAVAILABLE.title}</AlertTitle>
      <AlertDescription>{AI_UNAVAILABLE.description}</AlertDescription>
    </Alert>
  )
}
