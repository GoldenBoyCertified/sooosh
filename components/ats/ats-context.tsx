"use client"

import { useEffect, useState } from "react"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { HUB_BADGE } from "@/components/cv/cv-hub"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { originalAtsClient } from "@/lib/ats/client"
import type { Finding, Findings } from "@/lib/ats/findings"
import type { CV } from "@/lib/schemas/cv"
import { cn } from "cn"

/** Cuántos puntos se ven de entrada; el resto, en «Ver los N restantes». */
export const VISIBLE_FINDINGS = 5

/** Qué es un ATS y por qué importa. Sin cifras inventadas: dice también que no hay norma oficial (ver `docs/CONOCIMIENTO-ATS.md`, «Qué NO afirma»). */
export const ATS_EXPLAINER = {
  title: "¿Qué es un ATS y por qué importa?",
  body: "Un ATS (sistema de seguimiento de candidatos) es el programa con el que muchas empresas reciben y ordenan los CV antes de que una persona los lea. Si tu archivo tiene columnas, tablas, íconos o títulos poco comunes, puede leerse mal o desordenarse, y tu CV podría no aparecer en las búsquedas del reclutador.",
  note: "No hay una norma oficial y cada ATS lee distinto: seguimos las prácticas más repetidas en las guías de empleo.",
} as const

type State = { k: "loading" } | { k: "ready"; findings: Findings } | { k: "none" }

/** Una fila: el punto que falla, su importancia y cómo arreglarlo. */
function FindingRow({ f }: { f: Finding }) {
  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-medium">{f.title}</span>
        <Badge variant={f.weight === "C" ? "destructive" : "outline"} className={HUB_BADGE}>
          {f.level}
        </Badge>
      </div>
      <p className="text-xs leading-snug text-muted-foreground">{f.fix}</p>
    </li>
  )
}

/**
 * Contexto de la pantalla «Optimizar para ATS»: qué es un ATS y «Lo que le falta a tu CV» (los puntos de formato que NO cumple el archivo que subiste, del verificador de reglas: sin IA).
 * Solo se puede revisar un PDF o Word con texto; con otro archivo (imagen, CV reabierto sin archivo) lo dice.
 */
export function AtsContext({ cv, file, sourceText }: { cv: CV; file: { id: string; name: string; size: number }; sourceText?: string }) {
  const reviewable = file.size > 0
  const [state, setState] = useState<State>(reviewable ? { k: "loading" } : { k: "none" })
  useEffect(() => {
    if (!reviewable) return
    const ctl = new AbortController()
    originalAtsClient(cv, file.id, file.name, sourceText, ctl.signal).then(
      (v) => !ctl.signal.aborted && setState(v?.findings ? { k: "ready", findings: v.findings } : { k: "none" }),
      () => !ctl.signal.aborted && setState({ k: "none" }),
    )
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez por archivo
  }, [file.id])

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="ats-what" className="flex flex-col gap-2">
        <h2 id="ats-what" className="text-sm font-medium">
          {ATS_EXPLAINER.title}
        </h2>
        <p className="text-xs leading-snug text-muted-foreground">{ATS_EXPLAINER.body}</p>
        <p className="text-xs leading-snug text-muted-foreground">{ATS_EXPLAINER.note}</p>
      </section>
      <Separator />
      <section aria-labelledby="ats-missing" aria-live="polite" className="flex flex-col gap-2">
        <h2 id="ats-missing" className="text-sm font-medium">
          Lo que le falta a tu CV
        </h2>
        {state.k === "loading" && (
          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner /> Revisando tu archivo…
          </p>
        )}
        {state.k === "none" && <p className="text-xs leading-snug text-muted-foreground">No pudimos revisar tu archivo (solo leemos PDF y Word con texto). La versión ATS que generes abajo sí sigue el formato.</p>}
        {state.k === "ready" && <FindingsList findings={state.findings} />}
      </section>
    </div>
  )
}

function FindingsList({ findings }: { findings: Findings }) {
  const [open, setOpen] = useState(false)
  if (findings.fail.length === 0)
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <CheckIcon className="size-4 shrink-0" aria-hidden /> Tu archivo cumple los {findings.total} puntos de formato que revisamos.
      </p>
    )
  const first = findings.fail.slice(0, VISIBLE_FINDINGS)
  const rest = findings.fail.slice(VISIBLE_FINDINGS)
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs leading-snug text-muted-foreground">
        Tu archivo cumple {findings.ok} de {findings.total} puntos de formato. Esto es lo que conviene arreglar, de lo más a lo menos importante:
      </p>
      <ul className={cn("flex flex-col divide-y divide-border")}>
        {first.map((f) => (
          <FindingRow key={f.id} f={f} />
        ))}
      </ul>
      {rest.length > 0 && (
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" />}>
            {open ? "Ver menos" : `Ver los ${rest.length} restantes`}
            <ChevronDownIcon data-icon="inline-end" className={cn("motion-safe:transition-transform", open && "rotate-180")} aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="flex flex-col divide-y divide-border pt-2">
              {rest.map((f) => (
                <FindingRow key={f.id} f={f} />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  )
}
