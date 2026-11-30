"use client"

import { ChevronRightIcon } from "lucide-react"
import { CvFileCard } from "@/components/cv/cv-file-card"
import type { FileFacts } from "@/components/cv/validation-flow"
import { VerifyIcon } from "@/components/cv/verify-icon"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemSeparator, ItemTitle } from "@/components/ui/item"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { hubOptions, type HubOptionId } from "@/lib/cv/hub"

/**
 * «¿Qué quieres hacer con tu CV?»: la pantalla que sigue a subir el CV (y a la que se vuelve con el logo o «Salir» de la validación). A la izquierda la tarjeta del CV (`CvFileCard`)
 * y, a la derecha, tres opciones de igual peso, sin una «recomendada»: optimizar para ATS, validar los datos y continuar con una oferta (decisión de Juan, 30-nov-2026). Cada una dice si ya se hizo.
 * «Cambiar» empieza de nuevo (subir otro CV).
 */
export function CvHub({ file, validated, ats, onChangeFile, onChoose }: { file: FileFacts; validated: boolean; ats: { at: string; validated?: boolean } | undefined; onChangeFile: () => void; onChoose: (id: HubOptionId) => void }) {
  return (
    // Dos bloques lado a lado, como la validación (30-nov-2026, pedido de Juan): el CV a la izquierda y las opciones a la derecha, en un panel enmarcado; en móvil, uno sobre otro.
    <div className="grid w-full flex-1 gap-2 md:grid-cols-2 md:gap-4">
      <section aria-label="Tu archivo" className="flex min-h-80 flex-col items-center justify-center px-4 py-6 md:px-6">
        <div className="flex w-full flex-col items-center gap-6">
          <header className="flex max-w-sm flex-col items-center gap-1 text-center">
            <VerifyIcon aria-hidden className="mb-3 size-11 fill-foreground" />
            <h1 className="text-base leading-snug font-medium">Ya leímos tu CV</h1>
            <p className="text-sm leading-snug text-muted-foreground">Con él comparamos las ofertas y armamos tus CV para cada una.</p>
          </header>
          <div className="flex w-full max-w-sm flex-col items-center gap-4">
            <CvFileCard file={file} onChange={onChangeFile} />
            {file.notes.map((n) => (
              <p key={n} className="text-center text-xs text-muted-foreground">
                {n}
              </p>
            ))}
          </div>
        </div>
      </section>
      <section aria-labelledby="hub-title" className="flex min-h-80 flex-col justify-center p-4 md:p-6">
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h2 id="hub-title" className="text-base leading-snug font-medium">
              ¿Qué quieres hacer con tu CV?
            </h2>
            <p className="text-sm leading-snug text-muted-foreground">Elige por dónde empezar: puedes hacer las tres cosas, en el orden que quieras.</p>
          </div>
          {/* Sin bordes: una línea entre opciones. Cada fila lleva un botón de radio que es solo un indicador: apagado y deshabilitado mientras la acción no se completó, marcado y activo cuando sí
              (el radio no se toca; toda la fila es el botón, con un `after` que la cubre). «Continuar con una oferta» no es algo que se complete aquí: su radio queda siempre apagado. */}
          <ItemGroup className="gap-0">
            {hubOptions({ validated, ats }).map((o, i) => {
              const done = !!o.status?.done
              return (
                <div key={o.id}>
                  {i > 0 && <ItemSeparator className="my-0" />}
                  <Item className="relative min-h-11 gap-3 px-0 py-3 hover:bg-muted/30">
                    <RadioGroup value={done ? o.id : ""} className="w-auto" aria-hidden>
                      <RadioGroupItem value={o.id} disabled={!done} tabIndex={-1} className="pointer-events-none" aria-label={`${o.title}: ${o.status?.text ?? "pendiente"}`} />
                    </RadioGroup>
                    <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left outline-none after:absolute after:inset-0 focus-visible:underline" onClick={() => onChoose(o.id)}>
                      <ItemContent className="gap-0">
                        <ItemTitle>{o.title}</ItemTitle>
                        <ItemDescription className="line-clamp-none leading-snug">{o.description}</ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                      </ItemActions>
                    </button>
                  </Item>
                </div>
              )
            })}
          </ItemGroup>
        </div>
      </section>
    </div>
  )
}
