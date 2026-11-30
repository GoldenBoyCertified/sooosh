"use client"

import { useEffect, useState } from "react"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { HUB_BADGE } from "@/components/cv/cv-hub"
import { SwapText } from "@/components/motion/swap-text"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Spinner } from "@/components/ui/spinner"
import { originalAtsClient } from "@/lib/ats/client"
import { atsHeroTitle } from "@/lib/ats/hero"
import { token } from "@/lib/design-tokens"
import type { Finding, Findings } from "@/lib/ats/findings"
import type { CV } from "@/lib/schemas/cv"
import { cn } from "cn"

/** Cuántos puntos se ven de entrada; el resto, en «Ver los N restantes». */
export const VISIBLE_FINDINGS = 5

/** Qué es un ATS y por qué importa: es la descripción del título grande de la pantalla. Sin cifras inventadas: dice también que no hay norma oficial (ver `docs/CONOCIMIENTO-ATS.md`, «Qué NO afirma»). */
export const ATS_EXPLAINER = {
  body: "Un ATS es el programa con el que muchas empresas reciben y buscan CV. Si lee mal tu archivo, podrías no aparecer en las búsquedas.",
  note: "No hay una norma oficial: seguimos las prácticas más repetidas en las guías de empleo.",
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
 * «Lo que le falta a tu CV» en la pantalla «Optimizar para ATS»: los puntos de formato que NO cumple el archivo que subiste (del verificador de reglas: sin IA). Lo que es un ATS va en `AtsHero`.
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
      {/* En una cápsula (Juan, 30-nov-2026): borde gris suave y esquinas redondeadas, como el panel de la validación del CV. */}
      <section aria-labelledby="ats-missing" aria-live="polite" className="flex flex-col gap-2 rounded-2xl border p-4 md:p-6">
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

/**
 * Encabezado de la pantalla: título grande (`display-title`, el título grande estándar de la app) con la afinidad ATS y, debajo, la descripción: qué es un ATS (por defecto) o, al terminar de generar
 * la versión ATS, el aviso (disclaimer) con el porcentaje nuevo (Juan, 30-nov-2026). Cuando cambian, el texto se reemplaza con `SwapText` (desenfoque + desplazamiento), la microinteracción de la app.
 */
export function AtsHero({ ats, description }: { ats: { percent: number } | null | undefined; /** sustituye a «qué es un ATS» (el aviso de la versión generada) */ description?: string }) {
  const title = atsHeroTitle(ats)
  const text = description ?? `${ATS_EXPLAINER.body} ${ATS_EXPLAINER.note}`
  return (
    <header className="flex flex-col gap-3">
      <h2 className={token("display-title")}>
        <SwapText id={title}>{title}</SwapText>
      </h2>
      <SwapText id={text} className="w-full">
        <p className="text-sm leading-snug text-muted-foreground">{text}</p>
      </SwapText>
    </header>
  )
}
