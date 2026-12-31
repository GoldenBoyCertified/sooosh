"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Spinner } from "@/components/ui/spinner"
import type { Funnel } from "@/lib/sources/types"

type Api = (path: string, init?: RequestInit) => Promise<Record<string, unknown>>
type Run = { target: string; at: string | null; funnel: Funnel }

const REASONS: Record<string, { label: string; hint: string; canFix: boolean }> = {
  noTech: { label: "Fuera del sector", hint: "Entró, pero su cargo no es de tecnología o diseño.", canFix: true },
  prefiltradas: { label: "Descartadas por el título", hint: "Ni se abrieron: el título de la dirección no parecía del sector.", canFix: true },
  fueraDeRegion: { label: "Fuera de región", hint: "No son de Latinoamérica ni remotas para la región.", canFix: false },
  portugues: { label: "En portugués", hint: "Se descartan por el idioma.", canFix: false },
  antiguas: { label: "Muy antiguas", hint: "Publicadas hace más de 45 días.", canFix: false },
  pocaCalidad: { label: "Poca información", hint: "Nuevas con casi nada de contenido (puntaje de calidad bajo).", canFix: false },
  duplicadas: { label: "Repetidas", hint: "Ya llegaron de otra fuente.", canFix: false },
  sinTitulo: { label: "Sin cargo", hint: "La fuente no trajo título.", canFix: false },
}

/** Palabras de un título para una regla «incluir»: sin tildes, mayúsculas ni palabras sueltas muy cortas. */
function wordsOf(title: string) {
  const folded = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  return [...new Set(folded.split(/[^a-z0-9+#]+/).filter((w) => w.length >= 3))].slice(0, 8)
}

/** «Qué descartamos hoy»: el embudo de la última corrida de cada tarea, con ejemplos, para rescatar lo valioso con una regla. */
export function DiscardsAdmin({ api }: { api: Api }) {
  const [runs, setRuns] = useState<Run[] | null>(null)
  const [families, setFamilies] = useState<Record<string, string>>({})
  const [family, setFamily] = useState("desarrollo")
  const [suspicious, setSuspicious] = useState<string[]>([])
  const [done, setDone] = useState<Set<string>>(new Set())

  useEffect(() => {
    let alive = true
    api("/api/sources/discards")
      .then((d) => alive && setRuns(d.runs as Run[]))
      .catch((e: Error) => {
        if (alive) {
          setRuns([])
          toast.error(e.message)
        }
      })
    api("/api/sources/suspicious")
      .then((d) => alive && setSuspicious(d.items as string[]))
      .catch(() => {})
    api("/api/role-rules")
      .then((d) => alive && setFamilies(d.families as Record<string, string>))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [api])

  const rescue = async (line: string) => {
    const title = line.split(" · ")[1]?.split(" → ")[0] ?? ""
    const words = wordsOf(title)
    if (!words.length) return toast.error("No pude sacar palabras de ese título.")
    try {
      await api("/api/role-rules", { method: "POST", body: JSON.stringify({ kind: "incluir", family, words, matchAll: true, note: `Rescatada desde descartes: ${title}`.slice(0, 200) }) })
      setDone((d) => new Set(d).add(line))
      toast.success("Regla guardada. Se aplica en la próxima sincronización.")
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  if (!runs) return <Spinner />
  if (!runs.length && !suspicious.length) return <p className="text-sm text-muted-foreground">Aún no hay corridas con detalle. Aparecen tras la próxima sincronización.</p>

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="text-xs text-muted-foreground">Si un ejemplo sí era una oferta válida, elige su familia y toca «Era válida»: se crea una regla con las palabras del título.</p>
        <NativeSelect aria-label="Familia para las reglas nuevas" value={family} onChange={(e) => setFamily(e.target.value)}>
          {Object.entries(families)
            .filter(([k]) => k !== "otros")
            .map(([k, label]) => (
              <NativeSelectOption key={k} value={k}>
                {label}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      </div>
      {suspicious.length > 0 && (
        <section className="flex min-w-0 flex-col gap-2">
          <h3 className="text-sm font-medium">Descartadas sospechosas</h3>
          <p className="text-xs text-muted-foreground">Quedaron fuera, pero su título menciona algo del sector. Si alguna sí vale, toca «Era válida».</p>
          {suspicious.map((line) => (
            <div key={line} className="flex min-w-0 items-center justify-between gap-2">
              <p className="min-w-0 break-words text-xs">{line}</p>
              <Button variant="ghost" size="sm" disabled={done.has(line)} onClick={() => void rescue(line)}>
                {done.has(line) ? "Guardada" : "Era válida"}
              </Button>
            </div>
          ))}
        </section>
      )}
      {runs.map((run) => {
        const f = run.funnel
        const counts: Record<string, number> = { noTech: f.noTech, prefiltradas: f.prefiltradas, fueraDeRegion: f.fueraDeRegion - (f.portugues ?? 0), portugues: f.portugues ?? 0, antiguas: f.antiguas ?? 0, pocaCalidad: f.pocaCalidad ?? 0, duplicadas: f.duplicadas }
        return (
          <section key={run.target} className="flex min-w-0 flex-col gap-2">
            <h3 className="truncate text-sm font-medium">{run.target}</h3>
            <p className="text-xs text-muted-foreground">
              {f.leidas} leídas → {f.nuevas} nuevas, {f.actualizadas} actualizadas
            </p>
            {Object.entries(REASONS).map(([key, meta]) => {
              const n = counts[key] ?? 0
              const lines = f.muestras?.[key] ?? []
              if (!n && !lines.length) return null
              return (
                <Collapsible key={key} className="min-w-0">
                  <CollapsibleTrigger className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate">{meta.label}</span>
                    <span className="shrink-0 text-muted-foreground">{n}</span>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="flex min-w-0 flex-col gap-2 pb-2">
                    <p className="text-xs text-muted-foreground">{meta.hint}</p>
                    {lines.map((line) => (
                      <div key={line} className="flex min-w-0 items-center justify-between gap-2">
                        <p className="min-w-0 break-words text-xs">{line}</p>
                        {meta.canFix && (
                          <Button variant="ghost" size="sm" disabled={done.has(line)} onClick={() => void rescue(line)}>
                            {done.has(line) ? "Guardada" : "Era válida"}
                          </Button>
                        )}
                      </div>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
