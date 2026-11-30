"use client"

import { CheckIcon, CircleAlertIcon, DownloadIcon, FileTextIcon } from "lucide-react"
import { Attachment, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle, AttachmentTrigger } from "@/components/ui/attachment"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { saveBlob } from "@/lib/ats/client"
import type { AtsPhase } from "@/components/ats/use-ats-generation"

const pagesText = (n: number) => `${n} ${n === 1 ? "página" : "páginas"}`

/**
 * Resultado de la versión ATS ya generada: avisos, la verificación AGRUPADA por tema (sin el detalle de cada regla; pedido de Juan, 23-nov-2026) y los archivos para descargar (PDF y Word).
 * El porcentaje y el aviso («Mide el formato según guías públicas…») ya no van aquí: van en el título grande de la pantalla (Juan, 30-nov-2026).
 */
export function AtsResult({ phase, onReverify }: { phase: AtsPhase; onReverify: () => void }) {
  if (phase.k !== "ready" && phase.k !== "verified") return null
  const bundle = phase.bundle
  const view = phase.k === "verified" ? phase.view : null
  const files = (
    <div className="flex flex-col gap-2">
      {([["PDF", bundle.pdf, `${pagesText(bundle.pages)}`], ["Word", bundle.docx, "Documento .docx"]] as const).map(([kind, f, note]) => (
        <Attachment key={kind} state="done" className="w-full">
          <AttachmentTrigger aria-label={`Descargar ${kind}`} onClick={() => saveBlob(f.blob, f.name)} />
          <AttachmentMedia>
            <FileTextIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>{f.name}</AttachmentTitle>
            <AttachmentDescription>
              {kind} · {note}
            </AttachmentDescription>
          </AttachmentContent>
          <AttachmentActions>
            <span aria-hidden className="grid size-6 place-items-center">
              <DownloadIcon className="size-4" />
            </span>
          </AttachmentActions>
        </Attachment>
      ))}
    </div>
  )

  return (
    <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium">Tu versión ATS está lista</p>
            {bundle.summary && <p className="text-xs text-muted-foreground">El resumen lo propuso la IA local a partir de tu CV: revísalo antes de enviarlo.</p>}
            {!bundle.summary && !bundle.summaryFromCv && bundle.summaryReason && <p className="text-xs text-muted-foreground">Tu CV no traía resumen y no se pudo redactar uno sin inventar datos: esa sección no aparece.</p>}
            {bundle.warnings.map((w) => (
              <p key={w} className="text-xs text-muted-foreground">
                {w}
              </p>
            ))}
          </div>
          {view ? (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={view.validated ? "default" : "outline"}>
                    {view.validated ? <CheckIcon data-icon="inline-start" /> : <CircleAlertIcon data-icon="inline-start" />}
                    {view.validated ? "Validado" : view.labelText}
                  </Badge>
                </div>
                {view.readRate != null && <p className="text-xs text-muted-foreground">Un lector automático recupera el {view.readRate} % del contenido del archivo.</p>}
              </div>
              <ul className="flex flex-col gap-2 text-sm">
                {view.groups.map((g) => (
                  <li key={g.group} className="flex items-center gap-2">
                    {g.status === "ok" ? <CheckIcon className="size-4 shrink-0" /> : <CircleAlertIcon className="size-4 shrink-0 text-destructive" />}
                    <span>{g.label}</span>
                    {g.status === "revisar" && <span className="text-xs text-muted-foreground">· por revisar</span>}
                  </li>
                ))}
              </ul>
              {view.readback.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">Así te lee un ATS</p>
                  <p className="text-xs text-muted-foreground">Lo que un lector automático logra extraer de tu archivo.</p>
                  <ul className="flex flex-col gap-2 text-sm">
                    {view.readback.map((r) => (
                      <li key={r.label} className="flex items-center gap-2">
                        {r.ok ? <CheckIcon className="size-4 shrink-0" /> : <CircleAlertIcon className="size-4 shrink-0 text-destructive" />}
                        <span>{r.label}</span>
                        <span className="min-w-0 truncate text-xs text-muted-foreground">· {r.value}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {view.tips.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">Consejos para tu CV</p>
                  <p className="text-xs text-muted-foreground">Dependen de lo que escribiste, no del formato; no restan del porcentaje.</p>
                  <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
                    {view.tips.map((t) => (
                      <li key={t.id}>{t.fix}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}

      {files}

      {phase.k === "ready" && (
        <Button className="self-start" variant="outline" onClick={onReverify}>
          Verificar de nuevo
        </Button>
      )}
    </div>
  )
}
