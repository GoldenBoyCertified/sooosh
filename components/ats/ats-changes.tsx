"use client"

import { CheckIcon, CircleAlertIcon } from "lucide-react"
import { LimitedList } from "@/components/ats/ats-context"
import type { OriginalState } from "@/components/ats/use-original-findings"
import { HUB_BADGE } from "@/components/cv/cv-hub"
import { Badge } from "@/components/ui/badge"
import { changesSummary, type Finding } from "@/lib/ats/findings"
import type { VerifyView } from "@/lib/ats/verify"
import { cn } from "cn"

function ChangeRow({ f, fixed }: { f: Finding; fixed: boolean }) {
  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {fixed ? <CheckIcon className="size-4 shrink-0" aria-hidden /> : <CircleAlertIcon className="size-4 shrink-0 text-destructive" aria-hidden />}
        <span className="text-sm font-medium">{f.title}</span>
        <Badge variant={fixed ? "outline" : "destructive"} className={cn(HUB_BADGE)}>
          {fixed ? "Corregido" : "Sigue pendiente"}
        </Badge>
      </div>
      <p className="text-xs leading-snug text-muted-foreground">{fixed ? f.groupLabel : f.fix}</p>
    </li>
  )
}

/**
 * «Lo que cambiamos»: punto por punto, lo que el archivo ORIGINAL no cumplía y la versión ATS generada ya cumple (o sigue sin cumplir), en la misma cápsula de borde gris suave de «Lo que le falta a tu CV»
 * (Juan, 30-nov-2026). Sale de comparar los dos informes del verificador (sin IA). Sin informe del original (imagen, CV reabierto) o sin nada que corregir, no se muestra.
 */
export function AtsChanges({ original, view }: { original: OriginalState; view: VerifyView }) {
  if (original.k !== "ready" || original.findings.fail.length === 0) return null
  const { fixed, pending } = changesSummary(original.findings.fail, view.findings.fail)
  const total = original.findings.fail.length
  return (
    <section aria-labelledby="ats-changes" className="flex flex-col gap-2 rounded-2xl border p-4 md:p-6">
      <h2 id="ats-changes" className="text-sm font-medium">
        Lo que cambiamos
      </h2>
      <div className="flex flex-col gap-4">
        <p className="text-xs leading-snug text-muted-foreground">
          {pending.length === 0 ? `Corregimos los ${total} puntos de formato que tu archivo original no cumplía.` : `Corregimos ${fixed.length} de los ${total} puntos de formato que tu archivo original no cumplía.`}
        </p>
        <LimitedList items={[...pending.map((f) => ({ f, fixed: false })), ...fixed.map((f) => ({ f, fixed: true }))]} limit={5} render={(x) => <ChangeRow key={x.f.id} f={x.f} fixed={x.fixed} />} />
      </div>
    </section>
  )
}
