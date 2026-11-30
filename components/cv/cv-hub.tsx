"use client"

import { CheckIcon, ChevronRightIcon } from "lucide-react"
import { CvFileCard } from "@/components/cv/cv-file-card"
import type { FileFacts } from "@/components/cv/validation-flow"
import { VerifyIcon } from "@/components/cv/verify-icon"
import { Badge } from "@/components/ui/badge"
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item"
import { hubOptions, type HubOptionId } from "@/lib/cv/hub"

/**
 * «¿Qué quieres hacer con tu CV?»: la pantalla que sigue a subir el CV (y a la que se vuelve con el logo o «Salir» de la validación). La tarjeta del CV (`CvFileCard`) y tres
 * opciones de igual peso, sin una «recomendada»: optimizar para ATS, validar los datos y continuar con una oferta (decisión de Juan, 30-nov-2026). Cada una dice si ya se hizo.
 * «Cambiar» empieza de nuevo (subir otro CV).
 */
export function CvHub({ file, validated, ats, onChangeFile, onChoose }: { file: FileFacts; validated: boolean; ats: { at: string; validated?: boolean } | undefined; onChangeFile: () => void; onChoose: (id: HubOptionId) => void }) {
  return (
    <section aria-labelledby="hub-title" className="mx-auto my-auto flex w-full max-w-md flex-col items-stretch gap-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <VerifyIcon aria-hidden className="size-11 fill-foreground" />
        <div className="flex flex-col gap-1">
          <h1 id="hub-title" className="text-base leading-snug font-medium">
            ¿Qué quieres hacer con tu CV?
          </h1>
          <p className="text-sm leading-snug text-muted-foreground">Ya lo leímos. Elige por dónde empezar: puedes hacer las tres cosas, en el orden que quieras.</p>
        </div>
      </div>
      <CvFileCard file={file} onChange={onChangeFile} />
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
    </section>
  )
}
