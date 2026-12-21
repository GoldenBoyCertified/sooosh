"use client"

import { useState } from "react"
import Link from "next/link"
import { PostPicker } from "@/components/offers/post-picker"
import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { PostItem } from "@/lib/offer/post"

type Answer = { kind: "offer"; created: boolean; title: string; company: string | null } | { kind: "company"; found: { name: string } } | { kind: "post"; items: PostItem[] }

const STEPS = [
  "Abre la app «Atajos» y crea un atajo llamado «Guardar en Sooosh».",
  "En sus detalles (ⓘ) activa «Mostrar en hoja para compartir» y acepta URL, texto y páginas de Safari.",
  "Añade la acción «Codificar URL» y dale la «Entrada del atajo».",
  "Añade «Abrir URL» con la dirección de abajo y, al final, el texto codificado.",
]

/** La pantalla que recibe un enlace compartido: se guarda al pulsar (nunca solo, para que un enlace ajeno no escriba en tu cuenta). Sin enlace, explica cómo compartir. */
export function SaveShared({ link, address }: { link: string | null; /** dirección que va en el Atajo */ address: string }) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: link }) })
      const data = (await res.json().catch(() => ({}))) as Answer & { error?: string }
      if (!res.ok) throw new Error(data.error ?? "No pudimos revisar ese enlace.")
      setAnswer(data)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!link)
    return (
      <div className="flex flex-col gap-6">
        <p className="text-sm text-muted-foreground">Guarda una oferta desde LinkedIn o Safari con «Compartir», sin copiar ni pegar. Se prepara una sola vez.</p>
        <ol className="flex list-decimal flex-col gap-2 pl-6 text-sm">
          {STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="rounded-lg bg-muted p-3 text-sm break-all select-all">{address}</p>
        <p className="text-xs text-muted-foreground">Después: en la oferta toca «Compartir» y elige «Guardar en Sooosh».</p>
      </div>
    )

  if (answer?.kind === "post")
    return (
      <div className="flex flex-col gap-6">
        <PostPicker items={answer.items} />
        <Link href="/ofertas?tab=guardados" className={buttonVariants({ variant: "ghost", className: "w-fit self-center pointer-coarse:h-11" })}>
          <span className="truncate">Ver guardadas</span>
        </Link>
      </div>
    )

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm break-all text-muted-foreground">{link}</p>
      <div className="flex flex-col gap-2" aria-live="polite">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {answer?.kind === "offer" && (
          <p className="text-sm break-words">
            {answer.created ? "Guardada" : "Ya la tenías"}: <span className="font-medium">{answer.title}</span>
            {answer.company ? ` · ${answer.company}` : ""}
          </p>
        )}
        {answer?.kind === "company" && <p className="text-sm break-words">Es la página de empleo de {answer.found.name}, no una oferta. Síguela desde «Agregar».</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {answer ? (
          <Link href="/ofertas?tab=guardados" className={buttonVariants()}>
            <span className="truncate">Ver guardadas</span>
          </Link>
        ) : (
          <Button size="xl" disabled={busy} onClick={() => void save()}>
            {busy && <Spinner />}
            Guardar en Sooosh
          </Button>
        )}
        {error && (
          <Link href="/oferta" className={buttonVariants({ variant: "ghost" })}>
            <span className="truncate">Pegar el texto</span>
          </Link>
        )}
      </div>
    </div>
  )
}
