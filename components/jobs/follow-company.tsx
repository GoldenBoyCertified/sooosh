"use client"

import { useState, type FormEvent } from "react"
import { PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"

type Found = { name: string; total: number; sector: number; samples: string[] }
type Answer = { found: Found; followed: boolean; created?: number; error?: string }

/** Pegar la página de empleo de una empresa para que la app traiga sus vacantes del sector. */
export function FollowCompany({ onFollowed }: { onFollowed: () => void }) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState("")
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function ask(follow: boolean) {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, follow }) })
      const data = (await res.json()) as Answer
      if (!res.ok) throw new Error(data.error)
      if (follow) {
        toast.success(data.created === 1 ? "1 oferta nueva" : `${data.created ?? 0} ofertas nuevas`)
        setOpen(false)
        setUrl("")
        setAnswer(null)
        onFollowed()
      } else setAnswer(data)
    } catch (e) {
      setError((e as Error).message || "No pudimos revisar esa empresa.")
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (url.trim() && !busy) void ask(false)
  }

  const found = answer?.found
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="min-h-11 text-muted-foreground" />}>
        <PlusIcon aria-hidden />
        Seguir una empresa
      </DialogTrigger>
      <DialogContent className="flex flex-col gap-6">
        <DialogHeader>
          <DialogTitle>Seguir una empresa</DialogTitle>
          <DialogDescription>Pega su página de empleo y revisamos sus vacantes.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-2">
          <Field>
            <FieldLabel htmlFor="pagina-empleo">Página de empleo</FieldLabel>
            <Input id="pagina-empleo" inputMode="url" autoComplete="off" placeholder="empresa.com/empleo" value={url} onChange={(e) => { setUrl(e.target.value); setAnswer(null); setError("") }} />
            {error && <FieldError>{error}</FieldError>}
          </Field>
          <Button type="submit" variant={found ? "ghost" : "default"} className="min-h-11" disabled={busy || !url.trim()}>
            {busy && <Spinner />}
            Revisar
          </Button>
        </form>
        {found && (
          <div className="flex flex-col gap-2" aria-live="polite">
            <p className="text-sm font-medium break-words">{found.name}</p>
            <p className="text-sm text-muted-foreground">
              {found.sector ? `${found.sector} de sus ${found.total} vacantes son de tu sector.` : "Hoy no tiene vacantes de tu sector."}
              {answer.followed && " Ya la sigues."}
            </p>
            {found.samples.length > 0 && (
              <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                {found.samples.map((s) => (
                  <li key={s} className="truncate">{s}</li>
                ))}
              </ul>
            )}
            {found.sector > 0 && !answer.followed && (
              <Button className="min-h-11" disabled={busy} onClick={() => void ask(true)}>
                Seguir empresa
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
