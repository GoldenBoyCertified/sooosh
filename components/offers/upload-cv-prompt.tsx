"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"
import { AiUnavailable } from "@/components/cv/ai-unavailable"
import { parseCvFileSafe } from "@/components/jobs/parse-cv-file"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { prefetchExtras } from "@/lib/ats/prefetch"
import { useAiAvailable } from "@/lib/ai/use-ai-available"
import { friendlyReadError, pickCvFile } from "@/lib/profile/cv-drop"
import { setSearchProfile } from "@/lib/profile/search-profile"

const ACCEPT = `.${["pdf", "docx", "doc", "odt", "rtf", "txt", "md", "jpg", "jpeg", "png", "heic"].join(",.")}`

/**
 * Sin CV en la cuenta no hay nada que adaptar ni versión ATS que generar: en vez de esos botones, esta caja (1-dic-2026). El botón abre el selector de archivos del sistema; el CV se sube y se lee
 * AQUÍ MISMO (el mismo recorrido del panel «Mi CV»: `uploadAndParseCv`) y, al terminar, pasa a ser el perfil de la persona: la página muestra sola «Adaptar mi CV» y la versión ATS, sin salir de la oferta.
 * El CV queda sin validar (se valida desde el inicio); la tarjeta ATS ya avisa de eso.
 */
export function UploadCvPrompt() {
  const input = useRef<HTMLInputElement>(null)
  const aiDown = useAiAvailable() === false
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState("")
  const [error, setError] = useState("")

  const onFiles = async (files: FileList | null) => {
    if (busy) return
    const choice = pickCvFile(files)
    if (!choice.file) {
      setError(choice.error ?? "No llegó ningún archivo.")
      return
    }
    setBusy(true)
    setError("")
    try {
      const r = await parseCvFileSafe(choice.file, setStage)
      setSearchProfile(r.cv, r.fileId, r.sourceText, r.file)
      prefetchExtras(r.cv, r.sourceText, r.fileId)
      toast.success("CV listo: ya puedes adaptarlo a esta oferta")
    } catch (e) {
      setError(friendlyReadError((e as Error).message))
    } finally {
      setBusy(false)
      setStage("")
      if (input.current) input.current.value = ""
    }
  }

  return (
    <section aria-labelledby="upload-cv-title" className="flex flex-col gap-3 rounded-2xl bg-muted p-4">
      <h2 id="upload-cv-title" className="text-sm font-medium">
        Sube tu CV para esta oferta
      </h2>
      <p className="text-sm text-muted-foreground">Con tu CV medimos qué tanto encaja, lo adaptamos a lo que pide la oferta y generamos la versión ATS.</p>
      {aiDown ? (
        <AiUnavailable />
      ) : (
        <>
          <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-hidden accept={ACCEPT} onChange={(e) => void onFiles(e.target.files)} />
          <Button className="self-start" disabled={busy} onClick={() => input.current?.click()}>
            {busy && <Spinner aria-label="Leyendo" data-icon="inline-start" />}
            {busy ? "Leyendo tu CV…" : "Subir mi CV"}
          </Button>
          {busy && stage && (
            <p role="status" aria-live="polite" className="text-xs text-muted-foreground">
              {stage}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}
