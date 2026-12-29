"use client"

import { useEffect, useState } from "react"
import { ProgressLine } from "@/components/ai/progress-line"
import { nextProgress } from "@/lib/cv/progress"
import { cn } from "cn"

/**
 * EL cargador de la app (Juan, 28-dic-2026: «siempre el mismo loader, el de las ofertas; centrado en el medio de donde salga; sin esqueletos»): spinner + frase que cambia + porcentaje
 * (`ProgressLine`), centrado en el espacio que ocupa. Lo usan la lista de ofertas, todos los `Suspense` de las páginas y las esperas dentro de un bloque. No se inventan otros ni se
 * usan esqueletos (`Skeleton`). Los giros dentro de un botón que trabaja siguen siendo el `Spinner` de shadcn (es el mismo ícono).
 * `size="page"` llena el alto disponible (páginas y pestañas); `size="block"` es para una espera dentro de una tarjeta o sección. El porcentaje es una estimación por tiempo (sube rápido y se
 * acerca a 98 % sin llegar): el cargador desaparece cuando llegan los datos. No es una medición.
 */
export function PageLoader({ messages, label = "Cargando", size = "page", className }: { messages?: string[]; /** nombre accesible del avance */ label?: string; size?: "page" | "block"; className?: string }) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setValue((v) => nextProgress(v, 0, 0.03, 1)), 150)
    return () => clearInterval(t)
  }, [])
  return (
    <div className={cn("flex w-full items-center justify-center", size === "page" ? "min-h-80 flex-1" : "min-h-40 py-8", className)}>
      <ProgressLine soft messages={messages ?? [label, "Un momento más"]} percent={Math.floor(value)} label={label} />
    </div>
  )
}
