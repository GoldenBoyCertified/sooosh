"use client"

import { SidebarMenuButton } from "@/components/ui/sidebar"
import { useState, type FormEvent } from "react"
import Link from "next/link"
import { ClipboardPasteIcon, LinkIcon, PlusIcon } from "@/components/icons"
import { toast } from "sonner"
import { PostPicker } from "@/components/offers/post-picker"
import type { PostItem } from "@/lib/offer/post"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"

type Board = { name: string; total: number; sector: number; samples: string[]; url: string }
type Answer =
  | { kind: "offer"; created: boolean; title: string; company: string | null; suggestion: Board | null }
  | { kind: "company"; found: Board; followed: boolean }
  | { kind: "post"; items: PostItem[] }

/** Ofrece seguir una empresa: cuántas vacantes del sector tiene, ejemplos y el botón. */
function Follow({ board, followed, busy, onFollow }: { board: Board; followed: boolean; busy: boolean; onFollow: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium break-words">{board.name}</p>
      <p className="text-xs text-muted-foreground">
        {board.sector ? `${board.sector} de sus ${board.total} vacantes son de tu sector.` : "Hoy no tiene vacantes de tu sector."}
        {followed && " Ya la sigues."}
      </p>
      {board.samples.length > 0 && <p className="text-xs break-words text-muted-foreground">{board.samples.join(" · ")}</p>}
      {!followed && board.sector > 0 && (
        <Button size="sm" className="w-fit self-center pointer-coarse:h-11" disabled={busy} onClick={onFollow}>
          {busy && <Spinner />}
          Seguir empresa
        </Button>
      )}
    </div>
  )
}

/** «Pega cualquier enlace»: una oferta se guarda; la página de una empresa se puede seguir. */
export function LinkBox({ onChange }: { onChange?: (kind: "offer" | "company") => void }) {
  const [url, setUrl] = useState("")
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState<"read" | "follow" | null>(null)

  const post = async <T,>(path: string, body: object): Promise<T> => {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const data = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (!res.ok) throw new Error(data.error ?? "No pudimos revisar ese enlace.")
    return data
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    await read(url)
  }

  /** Un toque: lee el portapapeles y, si hay un enlace, lo guarda (en iPhone aparece el aviso «Pegar» de iOS). */
  async function paste() {
    try {
      const link = (await navigator.clipboard.readText()).match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[).,;]+$/, "")
      if (!link) return void toast.error("No hay ningún enlace copiado.")
      setUrl(link)
      await read(link)
    } catch {
      toast.error("No pude leer lo copiado. Pega el enlace en el campo.")
    }
  }

  async function read(link: string) {
    if (!link.trim() || busy) return
    setBusy("read")
    setError("")
    setAnswer(null)
    try {
      const a = await post<Answer>("/api/link", { url: link.trim() })
      setAnswer(a)
      setUrl("")
      if (a.kind === "offer") onChange?.("offer")
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function follow(board: Board) {
    setBusy("follow")
    try {
      const d = await post<{ created?: number }>("/api/companies", { url: board.url, follow: true })
      toast.success(`Sigues a ${board.name}${d.created ? ` · ${d.created} ofertas nuevas` : ""}`)
      setAnswer(null)
      onChange?.("company")
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <form onSubmit={submit} className="flex w-full gap-2">
        <InputGroup className="h-11 min-w-0 flex-1">
          <InputGroupAddon>
            <LinkIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput aria-label="Pega el enlace de una oferta o de una empresa" placeholder="Pega cualquier enlace" inputMode="url" autoComplete="off" value={url} onChange={(e) => { setUrl(e.target.value); setError("") }} />
          <InputGroupAddon align="inline-end">
            <InputGroupButton size="xs" aria-label="Pegar lo copiado y guardar" className="pointer-coarse:min-h-11" disabled={!!busy} onClick={() => void paste()}>
              <ClipboardPasteIcon aria-hidden />
              Pegar
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <Button type="submit" variant="outline" className="h-11 shrink-0" disabled={!url.trim() || !!busy}>
          {busy === "read" && <Spinner />}
          Agregar
        </Button>
      </form>
      <div className="flex flex-col gap-2" aria-live="polite">
        {error && (
          <>
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Link href="/oferta" className={buttonVariants({ variant: "ghost", size: "sm", className: "w-fit self-center pointer-coarse:h-11" })}>
              <span className="truncate">Pegar el texto</span>
            </Link>
          </>
        )}
        {answer?.kind === "offer" && (
          <>
            <p className="text-sm break-words">
              {answer.created ? "Guardada" : "Ya la tenías"}: <span className="font-medium">{answer.title}</span>
              {answer.company ? ` · ${answer.company}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">Queda de primera en «Ofertas» y en «Guardados».</p>
            {answer.suggestion && <Follow board={answer.suggestion} followed={false} busy={busy === "follow"} onFollow={() => void follow(answer.suggestion!)} />}
          </>
        )}
        {answer?.kind === "post" && <PostPicker items={answer.items} onSaved={() => onChange?.("offer")} />}
        {answer?.kind === "company" && <Follow board={answer.found} followed={answer.followed} busy={busy === "follow"} onFollow={() => void follow(answer.found)} />}
      </div>
    </div>
  )
}

/** La acción principal de la cabecera: abre el campo «Pega cualquier enlace». */
export function AddLink({ onChange, sidebar = false, open, onOpenChange, hideTrigger = false }: { onChange?: (kind: "offer" | "company") => void; /** abrirlo desde fuera (p. ej. desde el panel «Más») */ open?: boolean; onOpenChange?: (open: boolean) => void; /** sin botón propio: solo el diálogo */ hideTrigger?: boolean; /** dentro de la barra lateral: una fila más del menú (sin botón aparte) */ sidebar?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {hideTrigger ? null : sidebar ? (
        <DialogTrigger render={<SidebarMenuButton aria-label="Agregar enlace" />}>
          <PlusIcon aria-hidden />
          <span>Agregar</span>
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button variant="secondary" aria-label="Agregar enlace" className="pointer-coarse:h-11" />}>
          <PlusIcon data-icon="inline-start" aria-hidden />
          <span className="hidden truncate sm:inline">Agregar</span>
        </DialogTrigger>
      )}
      <DialogContent className="flex flex-col gap-6">
        <DialogHeader>
          <DialogTitle>Agregar enlace</DialogTitle>
          <DialogDescription>De una oferta o de la página de empleo de una empresa.</DialogDescription>
        </DialogHeader>
        <LinkBox onChange={onChange} />
        <Link href="/ajustes#atajo" className={buttonVariants({ variant: "ghost", size: "sm", className: "w-fit self-center pointer-coarse:h-11" })}>
          <span className="truncate">Guardar desde el teléfono</span>
        </Link>
      </DialogContent>
    </Dialog>
  )
}
