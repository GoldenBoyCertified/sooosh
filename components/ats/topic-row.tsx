"use client"

import { useState } from "react"
import { ChevronDownIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Progress } from "@/components/ui/progress"
import { explainTopicClient } from "@/lib/ats/client"
import type { TopicView } from "@/lib/ats/verify"

/** Los tópicos donde lo que falta está en el contenido del CV: la optimización no reescribe los logros de la persona. */
const CONTENT_TOPICS = new Set(["resumen", "experiencia"])

/**
 * Un tópico del resultado ATS: barra con la nota. Si no llega a 100 % se abre y dice POR QUÉ (las reglas que fallan, con lo encontrado y cómo corregirlo, sin IA) y ofrece «Explícame cómo mejorarlo»:
 * un consejo corto de la IA local, que solo ve las reglas (nunca el CV). Si Ollama no responde, sale el texto de las reglas.
 */
export function TopicRow({ topic }: { topic: TopicView }) {
  const issues = topic.issues ?? []
  const [advice, setAdvice] = useState<{ text: string; source: "ia" | "reglas" } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function explain() {
    setBusy(true)
    setError("")
    try {
      const r = await explainTopicClient(topic.label, issues)
      setAdvice({ text: r.advice, source: r.source })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const bar = (
    <Progress value={topic.percent} aria-label={topic.label}>
      <span className="min-w-0 flex-1 truncate text-sm">{topic.label}</span>
      <span className="text-sm tabular-nums text-muted-foreground">{topic.percent} %</span>
    </Progress>
  )
  if (topic.percent >= 100 || !issues.length) return <li>{bar}</li>
  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger className="group/topic flex w-full items-center gap-2 text-left" aria-label={`Por qué ${topic.label} baja`}>
          <div className="min-w-0 flex-1">{bar}</div>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/topic:rotate-180" aria-hidden />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-col gap-2 pt-2 text-xs text-muted-foreground">
            <ul className="flex flex-col gap-2">
              {issues.map((i) => (
                <li key={i.title} className="flex flex-col gap-0.5">
                  <span className="text-foreground">{i.title}</span>
                  {i.detail && <span>{i.detail}</span>}
                  <span>{i.fix}</span>
                </li>
              ))}
            </ul>
            {CONTENT_TOPICS.has(topic.id) && <p>Esto se corrige en tu CV: la optimización no reescribe tus logros.</p>}
            {advice ? (
              <p className="text-foreground">
                {advice.text} <span className="text-muted-foreground">({advice.source === "ia" ? "IA local" : "según las reglas"})</span>
              </p>
            ) : (
              <Button type="button" variant="outline" size="sm" className="self-start" disabled={busy} onClick={() => void explain()}>
                {busy ? "Pensando…" : "Explícame cómo mejorarlo"}
              </Button>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}
