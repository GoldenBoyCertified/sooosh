"use client"

import { useState } from "react"
import { PencilIcon, PlusIcon, SparklesIcon, Trash2Icon } from "@/components/icons"
import { toast } from "sonner"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { getResume } from "@/lib/profile/resume-store"
import type { CV } from "@/lib/schemas/cv"
import { LIMITS, MAX_STORIES, missingParts, storySchema, suggestFromCv, type Story } from "@/lib/stories/shape"

const newId = () => `hist-${crypto.randomUUID().slice(0, 8)}`
const blank = (): Story => ({ id: newId(), title: "", context: "", action: "", result: "", metric: "", skills: [], link: "", source: "manual", updatedAt: "" })

/** El perfil de «Your resume»: el de la cuenta; si no hay, el de este navegador. */
async function loadResume(): Promise<CV | null> {
  try {
    const r = await fetch("/api/resume", { cache: "no-store" })
    if (r.ok) {
      const j = (await r.json()) as { account: { cv: CV } | null }
      if (j.account?.cv) return j.account.cv
    }
  } catch {}
  return getResume()?.cv ?? null
}

/**
 * El banco de historias (Juan, 11-dic-2026): los logros que confirmas, con tus palabras, para las preguntas abiertas de las postulaciones. Aquí solo se crean, se completan
 * y se borran; cada cambio se guarda en la cuenta. Las sugerencias salen de las viñetas de «Your resume», tal cual: nada se inventa.
 */
export function StoriesManager({ initial }: { initial: Story[] }) {
  const [stories, setStories] = useState(initial)
  const [draft, setDraft] = useState<Story | null>(null)
  const [skillsText, setSkillsText] = useState("")
  const [suggestions, setSuggestions] = useState<Story[] | null>(null)
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [toDelete, setToDelete] = useState<Story | null>(null)
  const [busy, setBusy] = useState(false)

  const full = stories.length >= MAX_STORIES
  const parsed = draft ? storySchema.safeParse({ ...draft, skills: skillsText.split(",").map((s) => s.trim()).filter(Boolean) }) : null
  const problem = parsed && !parsed.success ? (parsed.error.issues[0]?.path[0] === "link" ? "El enlace debe empezar por http:// o https://." : parsed.error.issues[0]?.path[0] === "title" ? "Ponle un título." : parsed.error.issues[0]?.path.length ? "Revisa los campos: alguno es demasiado largo." : "Escribe al menos qué hiciste, el contexto o el resultado.") : null

  async function persist(next: Story[], ok: string): Promise<boolean> {
    setBusy(true)
    const res = await fetch("/api/stories", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ stories: next }) }).catch(() => null)
    setBusy(false)
    if (!res?.ok) {
      toast.error("No pudimos guardarlo. Inténtalo de nuevo.")
      return false
    }
    setStories(next)
    toast.success(ok)
    return true
  }

  function edit(s: Story) {
    setDraft(s)
    setSkillsText(s.skills.join(", "))
  }

  async function save() {
    if (!parsed?.success) return
    const story = { ...parsed.data, updatedAt: new Date().toISOString() }
    const next = stories.some((s) => s.id === story.id) ? stories.map((s) => (s.id === story.id ? story : s)) : [...stories, story]
    if (await persist(next, "Historia guardada")) setDraft(null)
  }

  async function suggest() {
    setLoadingSuggestions(true)
    const cv = await loadResume()
    setLoadingSuggestions(false)
    if (!cv) return toast.error("Primero completa «Your resume»: de ahí salen las sugerencias.")
    const found = suggestFromCv(cv, stories)
    if (!found.length) return toast.message("No encontré viñetas nuevas en tu experiencia.")
    setSuggestions(found)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => edit(blank())} disabled={full}>
          <PlusIcon aria-hidden />
          <span className="truncate">Agregar historia</span>
        </Button>
        <Button variant="outline" onClick={suggest} disabled={full || loadingSuggestions}>
          {loadingSuggestions ? <Spinner /> : <SparklesIcon aria-hidden />}
          <span className="truncate">Sugerir desde mi CV</span>
        </Button>
        <p className="text-xs text-muted-foreground">
          {stories.length} de {MAX_STORIES}
        </p>
      </div>

      {stories.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Aún no tienes historias</EmptyTitle>
            <EmptyDescription>Una historia es un logro real, con lo que hiciste, el resultado y una cifra. Con ellas, las preguntas abiertas de las postulaciones se responden con tus hechos y no con frases genéricas.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={suggest} disabled={loadingSuggestions}>
              {loadingSuggestions ? <Spinner /> : <SparklesIcon aria-hidden />}
              <span className="truncate">Empezar con mi experiencia</span>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="flex flex-col divide-y divide-foreground/10">
          {stories.map((s) => {
            const missing = missingParts(s)
            return (
              <li key={s.id} className="flex items-start justify-between gap-4 py-4 first:pt-0">
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="truncate text-sm font-medium">{s.title}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{s.action || s.context || s.result}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {s.metric && <Badge variant="secondary">{s.metric}</Badge>}
                    {missing.length > 0 && <span className="text-xs text-muted-foreground">Falta: {missing.join(", ")}</span>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" size="icon-sm" aria-label={`Editar «${s.title}»`} onClick={() => edit(s)}>
                    <PencilIcon aria-hidden />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Eliminar «${s.title}»`} onClick={() => setToDelete(s)}>
                    <Trash2Icon aria-hidden />
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-dvh no-scrollbar overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft && stories.some((s) => s.id === draft.id) ? "Editar historia" : "Nueva historia"}</DialogTitle>
            <DialogDescription>Cuéntala con tus palabras y con hechos reales. Lo que no recuerdes con certeza, déjalo vacío.</DialogDescription>
          </DialogHeader>
          {draft && (
            <div className="flex flex-col gap-6">
              <Field>
                <FieldLabel htmlFor="st-title">Título</FieldLabel>
                <Input id="st-title" value={draft.title} maxLength={LIMITS.title} placeholder="Rediseño del checkout" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="st-context">Contexto</FieldLabel>
                <Textarea id="st-context" value={draft.context} maxLength={LIMITS.context} rows={3} placeholder="¿Cuál era la situación?" onChange={(e) => setDraft({ ...draft, context: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="st-action">Lo que hiciste tú</FieldLabel>
                <Textarea id="st-action" value={draft.action} maxLength={LIMITS.action} rows={4} placeholder="Tu parte, en primera persona." onChange={(e) => setDraft({ ...draft, action: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="st-result">Resultado</FieldLabel>
                <Textarea id="st-result" value={draft.result} maxLength={LIMITS.result} rows={3} placeholder="¿Qué cambió gracias a eso?" onChange={(e) => setDraft({ ...draft, result: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="st-metric">Cifra</FieldLabel>
                <Input id="st-metric" value={draft.metric} maxLength={LIMITS.metric} placeholder="−30 % de abandono" onChange={(e) => setDraft({ ...draft, metric: e.target.value })} />
                <FieldDescription className="text-xs">Solo si es real y puedes sostenerla en una entrevista.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="st-skills">Habilidades</FieldLabel>
                <Input id="st-skills" value={skillsText} placeholder="Figma, investigación, sistemas de diseño" onChange={(e) => setSkillsText(e.target.value)} />
                <FieldDescription className="text-xs">Separadas por comas (hasta {LIMITS.skills}).</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="st-link">Enlace</FieldLabel>
                <Input id="st-link" value={draft.link} maxLength={LIMITS.link} placeholder="https://…" onChange={(e) => setDraft({ ...draft, link: e.target.value })} />
              </Field>
              {problem && <FieldError>{problem}</FieldError>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>
              <span className="truncate">Cancelar</span>
            </Button>
            <Button onClick={save} disabled={!parsed?.success || busy}>
              {busy && <Spinner />}
              <span className="truncate">Guardar</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={suggestions !== null} onOpenChange={(o) => !o && setSuggestions(null)}>
        <DialogContent className="max-h-dvh no-scrollbar overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Sugeridas desde tu experiencia</DialogTitle>
            <DialogDescription>Son viñetas de «Your resume», tal cual. Elige las que cuenten un logro tuyo y complétalas con el contexto y el resultado.</DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col divide-y divide-foreground/10">
            {(suggestions ?? []).map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-4 py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="truncate text-xs text-muted-foreground">{s.title}</p>
                  <p className="text-sm">{s.action}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSuggestions(null)
                    edit(s)
                  }}
                >
                  <span className="truncate">Usar</span>
                </Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta historia?</AlertDialogTitle>
            <AlertDialogDescription>Se borra de tu cuenta: «{toDelete?.title}».</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              <span className="truncate">Cancelar</span>
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (toDelete) await persist(stories.filter((s) => s.id !== toDelete.id), "Historia eliminada")
                setToDelete(null)
              }}
            >
              <span className="truncate">Eliminar</span>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
