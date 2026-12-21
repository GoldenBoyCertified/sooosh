"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { PostPicker } from "@/components/offers/post-picker"
import { ShortcutKey } from "@/components/offers/shortcut-key"
import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import type { PostItem } from "@/lib/offer/post"

type Answer = { kind: "offer"; created: boolean; title: string; company: string | null } | { kind: "company"; found: { name: string } } | { kind: "post"; items: PostItem[] }

const STEPS = [
  "Crea tu clave aquí abajo y cópiala.",
  "Abre el archivo del Atajo «Guardar en Sooosh», pulsa «Añadir atajo» y pega la clave cuando la pida.",
  "En la oferta toca «Compartir» y elige «Guardar en Sooosh». Te llega una notificación.",
]

/** La pantalla que recibe un enlace compartido: se guarda al pulsar (nunca solo, para que un enlace ajeno no escriba en tu cuenta). Sin enlace, explica cómo compartir. */
export function SaveShared({ link, list = false }: { link: string | null; /** llega del Atajo: es una publicación con varias ofertas */ list?: boolean }) {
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

  // La lista sale sola: `preview` no guarda nada, así que abrir un enlace ajeno no escribe en la cuenta.
  useEffect(() => {
    if (!list || !link) return
    fetch("/api/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: link, preview: true }) })
      .then((r) => r.json())
      .then((d: Answer) => {
        if (d.kind === "post") setAnswer(d)
      })
      .catch(() => {})
  }, [list, link])

  if (!link)
    return (
      <div className="flex flex-col gap-6">
        <p className="text-sm text-muted-foreground">Guarda ofertas con «Compartir», sin abrir Sooosh. Se prepara una vez.</p>
        <ol className="flex list-decimal flex-col gap-2 pl-6 text-sm">
          {STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <ShortcutKey />
        <a href="/Guardar%20en%20Sooosh.shortcut" download className={buttonVariants({ variant: "secondary", className: "w-fit self-center pointer-coarse:h-11" })}>
          <span className="truncate">Descargar el Atajo</span>
        </a>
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
