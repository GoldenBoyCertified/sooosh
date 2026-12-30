"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Trash2Icon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/motion/motion-switch"
import type { RoleRule } from "@/lib/jobs/role-rules-core"

type Api = (path: string, init?: RequestInit) => Promise<Record<string, unknown>>
type Preview = { total: number; examples: string[]; words: string[] }

/** Reglas de cargos editables: palabras que incluyen un título en una familia o lo excluyen. Se leen en la próxima sincronización. */
export function RoleRulesAdmin({ api, bare = false }: { api: Api; /** sin el título propio (cuando la hoja ya lo trae) */ bare?: boolean }) {
  const [rules, setRules] = useState<RoleRule[]>([])
  const [families, setFamilies] = useState<Record<string, string>>({})
  const [kind, setKind] = useState<"incluir" | "excluir">("incluir")
  const [family, setFamily] = useState("desarrollo")
  const [words, setWords] = useState("")
  const [matchAll, setMatchAll] = useState(true)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const d = await api("/api/role-rules")
    setRules(d.rules as RoleRule[])
    setFamilies(d.families as Record<string, string>)
  }, [api])

  useEffect(() => {
    let alive = true
    api("/api/role-rules")
      .then((d) => {
        if (!alive) return
        setRules(d.rules as RoleRule[])
        setFamilies(d.families as Record<string, string>)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [api])

  const body = (extra?: object) => JSON.stringify({ kind, family: kind === "incluir" ? family : undefined, words: words.split(/[\s,]+/).filter(Boolean), matchAll, ...extra })

  const check = async () => {
    setBusy(true)
    try {
      setPreview((await api("/api/role-rules", { method: "POST", body: body({ preview: true }) })) as unknown as Preview)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const save = async () => {
    setBusy(true)
    try {
      await api("/api/role-rules", { method: "POST", body: body() })
      setWords("")
      setPreview(null)
      toast.success("Regla guardada. Se aplica en la próxima sincronización.")
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const patch = async (id: string, change: { active?: boolean; remove?: boolean }) => {
    try {
      await api("/api/role-rules", { method: "PATCH", body: JSON.stringify({ id, ...change }) })
      await load()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <section className="flex flex-col gap-6" aria-labelledby="reglas-cargos">
      {!bare && (
        <div className="flex flex-col gap-1">
          <h2 id="reglas-cargos" className="text-lg font-medium">
            Reglas de cargos
          </h2>
          <p className="text-sm text-muted-foreground">Palabras que ubican un título en una familia o lo sacan de la app. Se suman a las reglas fijas.</p>
        </div>
      )}

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void check()
        }}
      >
        <Field>
          <FieldLabel htmlFor="rr-kind">Qué hace</FieldLabel>
          <NativeSelect id="rr-kind" value={kind} onChange={(e) => setKind(e.target.value as "incluir" | "excluir")}>
            <NativeSelectOption value="incluir">Incluir en una familia</NativeSelectOption>
            <NativeSelectOption value="excluir">Excluir de la app</NativeSelectOption>
          </NativeSelect>
        </Field>
        {kind === "incluir" && (
          <Field>
            <FieldLabel htmlFor="rr-family">Familia</FieldLabel>
            <NativeSelect id="rr-family" value={family} onChange={(e) => setFamily(e.target.value)}>
              {Object.entries(families)
                .filter(([k]) => k !== "otros")
                .map(([k, label]) => (
                  <NativeSelectOption key={k} value={k}>
                    {label}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor="rr-words">Palabras del título</FieldLabel>
          <Input id="rr-words" value={words} onChange={(e) => { setWords(e.target.value); setPreview(null) }} placeholder="product design engineer" autoCapitalize="none" autoCorrect="off" />
          <FieldDescription>Separadas por espacio o coma. Sin tildes ni mayúsculas.</FieldDescription>
        </Field>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-sm font-medium">{matchAll ? "Todas las palabras" : "Cualquiera de las palabras"}</p>
            <p className="text-xs text-muted-foreground">{matchAll ? "Más preciso: el título las lleva todas." : "Más amplio: basta con una."}</p>
          </div>
          <Switch checked={matchAll} onCheckedChange={(v) => { setMatchAll(v); setPreview(null) }} aria-label="Exigir todas las palabras" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="secondary" disabled={busy || !words.trim()}>
            {busy && <Spinner data-icon="inline-start" />} Ver cuántas ofertas encuentra
          </Button>
          <Button type="button" disabled={busy || !preview} onClick={() => void save()}>
            Guardar regla
          </Button>
        </div>
        {preview && (
          <div className="flex flex-col gap-1" role="status">
            <p className="text-sm font-medium">{preview.total === 0 ? "Hoy no encuentra ofertas activas." : `Hoy encuentra ${preview.total} ofertas activas.`}</p>
            {preview.examples.map((t) => (
              <p key={t} className="truncate text-xs text-muted-foreground">
                {t}
              </p>
            ))}
          </div>
        )}
      </form>

      <div className="flex flex-col gap-2">
        {rules.length === 0 && <p className="text-sm text-muted-foreground">Aún no hay reglas propias.</p>}
        {rules.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="truncate text-sm font-medium">{r.words.join(r.matchAll ? " + " : " | ")}</p>
              <p className="truncate text-xs text-muted-foreground">{r.kind === "excluir" ? "Excluir" : `Incluir en ${families[r.family ?? ""] ?? r.family}`}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Switch checked={r.active} onCheckedChange={(v) => void patch(r.id, { active: v })} aria-label={r.active ? "Pausar regla" : "Activar regla"} />
              <Button variant="ghost" size="icon" aria-label="Borrar regla" onClick={() => void patch(r.id, { remove: true })}>
                <Trash2Icon />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
