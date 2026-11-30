"use client"

import { CheckIcon, ChevronRightIcon } from "lucide-react"
import { CvFileCard } from "@/components/cv/cv-file-card"
import type { FileFacts } from "@/components/cv/validation-flow"
import { VerifyIcon } from "@/components/cv/verify-icon"
import { Badge } from "@/components/ui/badge"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item"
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
      <section aria-labelledby="hub-title" className="flex min-h-80 flex-col justify-center rounded-2xl border bg-background p-4 md:p-6">
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h2 id="hub-title" className="text-base leading-snug font-medium">
              ¿Qué quieres hacer con tu CV?
            </h2>
            <p className="text-sm leading-snug text-muted-foreground">Elige por dónde empezar: puedes hacer las tres cosas, en el orden que quieras.</p>
          </div>
          <ItemGroup className="gap-2">
            {hubOptions({ validated, ats }).map((o) => (
              <Item key={o.id} variant="outline" className="min-h-11 cursor-pointer hover:bg-muted/50" render={<button type="button" onClick={() => onChoose(o.id)} />}>
                <ItemContent>
                  <ItemTitle>{o.title}</ItemTitle>
                  <ItemDescription>{o.description}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  {o.status && (
                    <Badge variant={o.status.done ? "default" : "outline"}>
                      {o.status.done && <CheckIcon data-icon="inline-start" />}
                      {o.status.text}
                    </Badge>
                  )}
                  <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </div>
      </section>
    </div>
  )
}
