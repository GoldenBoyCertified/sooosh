"use client"

import { CheckIcon, MinusIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export type JsonPlan = { lines: string[]; ignored: string[]; source: string }

/** Antes de reemplazar el perfil con un JSON: qué trae, de dónde se leyó y qué no se pudo ubicar. Importar REEMPLAZA todo el formulario (decisión de Juan, 3-dic-2026); nada cambia hasta confirmar. */
export function JsonImportDialog({ plan, onConfirm, onCancel }: { plan: JsonPlan | null; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog open={!!plan} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Importar CV desde JSON</DialogTitle>
          <DialogDescription>Esto reemplaza todo lo que tienes ahora en el formulario. {plan?.source}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-80 flex-col gap-6 no-scrollbar overflow-y-auto">
          <section aria-label="Se importará" className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Se importará</h3>
            <ul className="flex flex-col gap-1">
              {plan?.lines.map((l) => (
                <li key={l} className="flex items-start gap-2 text-sm">
                  <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  {l}
                </li>
              ))}
            </ul>
          </section>
          {plan && plan.ignored.length > 0 && (
            <section aria-label="No se pudo ubicar" className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">No pudimos ubicar</h3>
              <ul className="flex flex-col gap-1">
                {plan.ignored.map((k) => (
                  <li key={k} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <MinusIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 break-words">{k}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button onClick={onConfirm}>Reemplazar mi perfil</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
