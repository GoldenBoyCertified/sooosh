"use client"

import { useState, type ReactNode } from "react"
import { CheckIcon, ChevronDownIcon } from "@/components/icons"
import { HUB_BADGE } from "@/components/cv/cv-hub"
import { PopNumber } from "@/components/magic/pop-number"
import { SwapText } from "@/components/motion/swap-text"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { StagesTrace } from "@/components/ats/ats-stages"
import type { OriginalState } from "@/components/ats/use-original-findings"
import { ORIGINAL_STAGES } from "@/lib/ats/client"
import { atsHeroTitle, READY_LABEL } from "@/lib/ats/hero"
import { token } from "@/lib/design-tokens"
import type { Finding, Findings } from "@/lib/ats/findings"
import { cn } from "cn"

/** Cuántos puntos se ven de entrada; el resto, en «Ver los N restantes». */
export const VISIBLE_FINDINGS = 5

/** Qué es un ATS y por qué importa: es la descripción del título grande de la pantalla. Sin cifras inventadas: dice también que no hay norma oficial (ver `docs/CONOCIMIENTO-ATS.md`, «Qué NO afirma»). */
export const ATS_EXPLAINER = {
  body: "Un ATS es el programa con el que muchas empresas reciben y buscan CV. Si lee mal tu archivo, podrías no aparecer en las búsquedas.",
  note: "No hay una norma oficial: seguimos las prácticas más repetidas en las guías de empleo.",
} as const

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
 * «Lo que le falta a tu CV» en la pantalla «Optimizar para ATS»: los puntos de formato que NO cumple el archivo que subiste (del verificador de reglas: sin IA), en una cápsula. Lo que es un ATS va en `AtsHero`.
 * Solo se puede revisar un PDF o Word con texto; con otro archivo (imagen, CV reabierto sin archivo) lo dice. El estado lo trae `useOriginalFindings`.
 */
export function AtsContext({ state }: { state: OriginalState }) {
  return (
    <div className="flex flex-col gap-6">
      {/* En una cápsula (Juan, 30-nov-2026): borde gris suave y esquinas redondeadas, como el panel de la validación del CV. */}
      <section aria-labelledby="ats-missing" aria-live="polite" className="flex flex-col gap-2 rounded-2xl bg-muted p-4 md:p-6">
        <h2 id="ats-missing" className="text-sm font-medium">
          Lo que le falta a tu CV
        </h2>
        {/* Mientras se revisa el archivo, los mismos pasos con su porcentaje que al generar (el avance lo informa el servidor, paso por paso). */}
        {state.k === "loading" && (
          <div className="pt-2">
            <StagesTrace labels={ORIGINAL_STAGES} current={state.stage} />
          </div>
        )}
        {state.k === "none" && <p className="text-xs leading-snug text-muted-foreground">No pudimos revisar tu archivo (solo leemos PDF y Word con texto). La versión ATS que generes abajo sí sigue el formato.</p>}
        {state.k === "ready" && <FindingsList findings={state.findings} />}
      </section>
    </div>
  )
}

/** Una lista de filas con las primeras `limit` a la vista y el resto en «Ver los N restantes» (desplegable). */
export function LimitedList<T>({ items, limit = VISIBLE_FINDINGS, render }: { items: T[]; limit?: number; render: (item: T) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const first = items.slice(0, limit)
  const rest = items.slice(limit)
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-border">{first.map(render)}</ul>
      {rest.length > 0 && (
        <Collapsible open={open} onOpenChange={setOpen}>
          <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" />}>
            {open ? "Ver menos" : `Ver los ${rest.length} restantes`}
            <ChevronDownIcon data-icon="inline-end" className={cn("motion-safe:transition-transform", open && "rotate-180")} aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="flex flex-col divide-y divide-border pt-2">{rest.map(render)}</ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  )
}

function FindingsList({ findings }: { findings: Findings }) {
  if (findings.fail.length === 0)
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <CheckIcon className="size-4 shrink-0" aria-hidden /> Tu archivo cumple los {findings.total} puntos de formato que revisamos.
      </p>
    )
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs leading-snug text-muted-foreground">
        Tu archivo cumple {findings.ok} de {findings.total} puntos de formato. Esto es lo que conviene arreglar, de lo más a lo menos importante:
      </p>
      <LimitedList items={findings.fail} render={(f) => <FindingRow key={f.id} f={f} />} />
    </div>
  )
}

/**
 * Encabezado de la pantalla: título grande (`display-title`, el título grande estándar de la app) con la afinidad ATS y, debajo, la descripción: qué es un ATS (por defecto) o, al terminar de generar
 * la versión ATS, el aviso (disclaimer) con el porcentaje nuevo (Juan, 30-nov-2026). El porcentaje es un `PopNumber` («number pop-in» de transitions.dev): al mostrarse (también al recargar la página)
 * sus dígitos entran, y cuando cambia de 69 a 97 los dígitos giran desde el viejo hasta el nuevo; `fromPercent` es el valor con el que se arranca al volver a mostrarse tras ocultarse. Los textos que
 * cambian (midiendo, sin medida, descripción) se reemplazan con `SwapText` (desenfoque + desplazamiento).
 */
export function AtsHero({ ats, ready = false, description, fromPercent }: { ats: { percent: number } | null | undefined; /** ya hay una versión ATS generada: el título dice «Tu versión ATS está lista» */ ready?: boolean; /** sustituye a «qué es un ATS» (el aviso de la versión generada) */ description?: string; /** el porcentaje con el que arrancar el efecto (el que se veía antes de ocultarse el título) */ fromPercent?: number }) {
  const title = atsHeroTitle(ats)
  const text = description ?? `${ATS_EXPLAINER.body} ${ATS_EXPLAINER.note}`
  return (
    <header className="flex flex-col gap-3">
      <h2 className={token("display-title")}>
        {ats ? (
          <>
            <SwapText id={ready ? "lista" : "afinidad"}>{ready ? READY_LABEL : "Afinidad ATS:"}</SwapText> <PopNumber value={String(ats.percent)} from={fromPercent === undefined ? undefined : String(fromPercent)} /> %
          </>
        ) : (
          <SwapText id={title}>{title}</SwapText>
        )}
      </h2>
      <SwapText id={text} className="w-full">
        <p className="text-sm leading-snug text-muted-foreground">{text}</p>
      </SwapText>
    </header>
  )
}
