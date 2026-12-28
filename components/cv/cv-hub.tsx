"use client"

import { ChevronRightIcon, FlameIcon } from "@/components/icons"
import { CvFileCard } from "@/components/cv/cv-file-card"
import type { FileFacts } from "@/components/cv/validation-flow"
import { VerifyIcon } from "@/components/cv/verify-icon"
import { Badge } from "@/components/ui/badge"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item"
import { Checkbox } from "@/components/ui/checkbox"
import { Spinner } from "@/components/ui/spinner"
import { hubOptions, type HubOptionId } from "@/lib/cv/hub"
import { cn } from "cn"

/**
 * Tamaño de TODAS las etiquetas del menú, con el mismo aire arriba/abajo que a los lados (Juan, 30-nov-2026): línea ajustada al texto (`leading-none`, 12 px) + `py-0.5` (2 px) + borde de 1 px
 * = 18 px de alto (`h-4.5`); a los lados `px-1` (4 px) + borde de 1 px. Entre el borde y las letras quedan ≈ 5 px en los cuatro lados (antes: 7 px a los lados y ≈ 3 px arriba y abajo).
 */
export const HUB_BADGE = "h-4.5 px-1 py-0.5 leading-none"

/**
 * «¿Qué quieres hacer con tu CV?»: la pantalla que sigue a subir el CV (y a la que se vuelve con el logo o «Salir» de la validación). La tarjeta del CV (`CvFileCard`) y tres
 * opciones de igual peso, sin una «recomendada»: optimizar para ATS, validar los datos y continuar con una oferta (decisión de Juan, 30-nov-2026). Cada una dice si ya se hizo.
 * «Cambiar» empieza de nuevo (subir otro CV).
 */
export function CvHub({ file, validated, ats, onChangeFile, onChoose }: { file: FileFacts; validated: boolean; ats: { at: string; validated?: boolean } | undefined; onChangeFile: () => void; onChoose: (id: HubOptionId) => void }) {
  return (
    <section aria-labelledby="hub-title" className="mx-auto my-auto flex w-full max-w-104 flex-col items-stretch gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <VerifyIcon aria-hidden className="size-11 fill-foreground" />
        <div className="flex flex-col gap-1">
          <h1 id="hub-title" className="text-base leading-snug font-medium">
            ¿Qué quieres hacer con tu CV?
          </h1>
          <p className="text-sm leading-snug text-muted-foreground">Ya lo leímos. Elige por dónde empezar: puedes hacer las tres cosas, en el orden que quieras.</p>
        </div>
      </div>
      {/* La afinidad ATS ya no va sobre la tarjeta del CV: vive dentro de la opción «Optimizar para ATS» (Juan, 30-nov-2026). */}
      <CvFileCard file={{ ...file, ats: null }} onChange={onChangeFile} />
      {/* Cada tarjeta lleva una casilla redonda con tick (checkbox) que es solo un indicador: apagado y deshabilitado mientras la acción no se completó, marcado y activo cuando sí. Toda la tarjeta es el botón
          (un `after` la cubre). «Continuar con una oferta» no se completa aquí: su casilla queda siempre apagada. */}
      <ItemGroup className="gap-2">
        {hubOptions({ validated, ats }).map((o) => {
          const done = !!o.status?.done
          return (
            <Item key={o.id} variant="outline" className="relative min-h-11 flex-nowrap hover:bg-muted/50">
              <Checkbox checked={done} disabled={!done} tabIndex={-1} className="pointer-events-none size-5 rounded-full" aria-label={`${o.title}: ${o.status?.text ?? "pendiente"}`} />
              <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left outline-none after:absolute after:inset-0 focus-visible:underline" onClick={() => onChoose(o.id)}>
                <ItemContent className="gap-0">
                  {/* La etiqueta de estado va junto al título, separada por gap-2 (8 px: el espacio entre elementos de un mismo bloque) y, si no caben en una línea, bajando con gap-y-1. */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <ItemTitle>{o.title}</ItemTitle>
                    {/* Mismo tamaño completado o no (sin ícono; lo completado ya lo dice el radio): solo cambia el relleno. */}
                    {o.status && (
                      <Badge variant={o.status.done ? "default" : "outline"} className={HUB_BADGE}>
                        {o.status.text}
                      </Badge>
                    )}
                    {/* La afinidad del archivo original con el formato ATS es una segunda etiqueta (solo el número, tipo `outline` como «Sin validar», en el color atenuado), del mismo tamaño y a gap-x-2 de la de estado (Juan, 30-nov-2026). */}
                    {o.id === "ats" && file.ats !== null && (
                      <Badge variant="outline" className={cn(HUB_BADGE, "text-muted-foreground")} title="Afinidad ATS: mide el formato de tu archivo original, no el de la versión que generes." aria-label={file.ats ? `Afinidad ATS ${file.ats.percent} %` : "Midiendo afinidad ATS"}>
                        {file.ats ? (
                          <>
                            <FlameIcon data-icon="inline-start" aria-hidden />
                            {file.ats.percent} %
                          </>
                        ) : (
                          <Spinner />
                        )}
                      </Badge>
                    )}
                  </div>
                  <ItemDescription className="line-clamp-2 leading-snug">{o.description}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                </ItemActions>
              </button>
            </Item>
          )
        })}
      </ItemGroup>
    </section>
  )
}
