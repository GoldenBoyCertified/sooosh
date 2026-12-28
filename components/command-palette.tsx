"use client"

import { sharedGet } from "@/lib/client/shared-get"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { BookmarkIcon, CornerDownLeftIcon } from "@/components/icons"
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from "@/components/ui/command"
import { fold } from "@/lib/keywords/normalize"
import { COMMANDS, PALETTE_EVENT, needsReload } from "@/lib/palette/commands"

type Saved = { id: string; title: string; company: string | null }

/** Paleta de órdenes (⌘K / Ctrl+K): saltar a una vista, crear una alerta o abrir una oferta guardada escribiendo. En el móvil se abre desde el menú de la cuenta. */
export function CommandPalette() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState<Saved[]>([])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener("keydown", onKey)
    window.addEventListener(PALETTE_EVENT, onOpen)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener(PALETTE_EVENT, onOpen)
    }
  }, [])

  // Las guardadas se leen al abrir (no antes): así la paleta no cuesta nada si no se usa.
  useEffect(() => {
    if (!open) return
    let alive = true
    sharedGet<{ offers?: Saved[] }>("/api/saved")
      .then(({ ok, data }) => (ok ? data?.offers ?? [] : []))
      .then((o) => alive && setSaved(o.slice(0, 50)))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [open])

  const go = (href: string) => {
    setOpen(false)
    if (needsReload(href, window.location.pathname)) window.location.assign(href)
    else router.push(href)
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Buscar en Sooosh" description="Escribe una vista, una acción o una oferta guardada." className="sm:max-w-lg">
      {/* Búsqueda por trozos de palabra, sin tildes ni mayúsculas (la difusa de cmdk acierta con cosas que no tienen nada que ver). */}
      <Command filter={(value, search) => (search.split(/\s+/).filter(Boolean).every((w) => fold(value).includes(fold(w))) ? 1 : 0)}>
      <CommandInput placeholder="Ir a… o buscar una oferta guardada" />
      <CommandList>
        <CommandEmpty>Nada coincide.</CommandEmpty>
        {(["Ir a", "Acciones"] as const).map((g) => (
          <CommandGroup key={g} heading={g}>
            {COMMANDS.filter((c) => c.group === g).map((c) => (
              <CommandItem key={c.id} value={`${c.label} ${c.hint ?? ""} ${(c.keywords ?? []).join(" ")}`} onSelect={() => go(c.href)}>
                <span className="min-w-0 truncate">{c.label}</span>
                {c.hint && <span className="min-w-0 truncate text-xs text-muted-foreground">{c.hint}</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {saved.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Tus guardadas">
              {saved.map((o) => (
                <CommandItem key={o.id} value={`guardada ${o.title} ${o.company ?? ""}`} onSelect={() => go(`/mis-ofertas/${o.id}`)}>
                  <BookmarkIcon aria-hidden />
                  <span className="min-w-0 truncate">{o.title}{o.company ? ` · ${o.company}` : ""}</span>
                  <CommandShortcut><CornerDownLeftIcon aria-hidden /></CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
      </Command>
    </CommandDialog>
  )
}
