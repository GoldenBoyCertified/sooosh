"use client"

import { useState, type ReactNode } from "react"
import { FileTextIcon, XIcon } from "lucide-react"
import { ChangeCvDialog } from "@/components/cv/change-cv-dialog"
import { Attachment, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from "@/components/ui/attachment"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { formatBytes } from "@/lib/uploads"
import { cn } from "cn"

export type CvFile = {
  /** nombre original del archivo, con su extensión */
  name: string
  /** «DOCX · 12 KB · leído en 1 s» (se arma con `cvFileDetail`) */
  detail: string
  /** afinidad del archivo original con el formato ATS: `undefined` = midiendo, `null` = no hay medida */
  ats?: { percent: number } | null
}

/** Segunda línea de la tarjeta: tipo, peso y lo que tardó la lectura. Sin archivo (CV reabierto) lo dice, sin inventar datos. */
export function cvFileDetail(file?: { type: string; size: number }, readMs?: number): string {
  const base = file && file.size > 0 ? `${file.type} · ${formatBytes(file.size)}` : file?.type || "Reabierto desde el historial"
  return readMs ? `${base} · leído en ${Math.max(1, Math.round(readMs / 1000))} s` : base
}

/**
 * LA tarjeta del CV de la persona: la única que se usa para mostrar su CV en cualquier pantalla (contrato en `docs/DESIGN-PATTERNS.md`,
 * «Tarjeta del CV»). Afinidad ATS arriba, archivo en medio y «Cambiar», que siempre pide confirmación antes de reemplazar el CV.
 */
export function CvFileCard({ file, onChange, changeHref, atsAlign = "center", className, badge, format }: {
  /** etiqueta junto al título del archivo (p. ej. «Validado» en la versión ATS generada) */
  badge?: ReactNode
  /** con formatos para elegir (la versión ATS generada: PDF o Word): en el extremo derecho, un desplegable en lugar de la «x» de cambiar */
  format?: { value: string; options: readonly { value: string; label: string }[]; onValueChange: (value: string) => void }
  file: CvFile; /** alineación de la línea de afinidad; «start» solo en la validación del journey */ atsAlign?: "center" | "start"; /** se ejecuta al confirmar el cambio */ onChange: () => void; /** a dónde se va al confirmar, si hay que salir de la pantalla */ changeHref?: string; className?: string }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className={cn("flex w-full flex-col gap-2", className)}>
      {file.ats !== null && (
        <p className={cn("flex items-center gap-2 text-xs text-muted-foreground/80", atsAlign === "center" ? "justify-center" : "justify-start")} title="Mide el formato de tu archivo original según guías públicas de ATS; no garantiza que un ATS concreto lo acepte.">
          {!file.ats && <Spinner />}
          {file.ats ? `Afinidad ATS · ${file.ats.percent} %` : "Midiendo afinidad ATS"}
        </p>
      )}
      <Attachment state="done" className="w-full border-0">
        <AttachmentMedia>
          <FileTextIcon />
        </AttachmentMedia>
        <AttachmentContent>
          {badge ? (
            // El título y su etiqueta, separados por gap-x-2 (8 px); si no caben en una línea, la etiqueta baja.
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <AttachmentTitle className="min-w-0">{file.name}</AttachmentTitle>
              {badge}
            </div>
          ) : (
            <AttachmentTitle>{file.name}</AttachmentTitle>
          )}
          <AttachmentDescription>{file.detail}</AttachmentDescription>
        </AttachmentContent>
        <AttachmentActions>
          {format ? (
            <Select items={format.options} value={format.value} onValueChange={(v) => v && v !== format.value && format.onValueChange(v)}>
              <SelectTrigger size="sm" aria-label="Tipo de archivo a descargar" className="w-24 shrink-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false} align="end">
                {format.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Cambiar CV" title="Cambiar CV" onClick={() => setConfirming(true)}>
              <XIcon />
            </Button>
          )}
        </AttachmentActions>
      </Attachment>
      <ChangeCvDialog open={confirming} onOpenChange={setConfirming} onConfirm={onChange} confirmHref={changeHref} />
    </div>
  )
}
