"use client"

import { useEffect, useState } from "react"
import { CompanyDirectory } from "@/components/sources/company-directory"
import { PortalGrid } from "@/components/jobs/sources-status"
import { LoadingState } from "@/components/ai/loading-state"
import { PillTabsList, PillTabsTrigger } from "@/components/pill-tabs"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import type { CompanyCard } from "@/lib/sources/directory"
import type { SourceStatus } from "@/lib/sources/status"

type Data = { sources: SourceStatus[]; companies: CompanyCard[]; at: number }
const MESSAGES = ["Revisando el estado de cada fuente…", "Contando las ofertas activas…", "Mirando el historial de lecturas…"]

/** Pestaña «Fuentes»: de dónde salen las ofertas. */
export function SourcesTab() {
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    fetch("/api/sources/directory")
      .then(async (r) => {
        if (!r.ok) throw new Error()
        const d = (await r.json()) as Omit<Data, "at">
        if (alive) setData({ ...d, at: Date.now() })
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [])

  if (failed) return <p role="alert" className="text-sm text-destructive">No se pudieron cargar las fuentes. Inténtalo de nuevo.</p>
  if (!data) return <div className="flex justify-center py-16"><LoadingState messages={MESSAGES} /></div>
  return (
    <Tabs defaultValue="portales" className="gap-2">
      <PillTabsList>
        <PillTabsTrigger value="portales">Portales · {data.sources.length}</PillTabsTrigger>
        <PillTabsTrigger value="empresas">Empresas · {data.companies.length}</PillTabsTrigger>
      </PillTabsList>
      <TabsContent value="portales">
        <PortalGrid sources={data.sources} at={data.at} />
      </TabsContent>
      <TabsContent value="empresas">
        <CompanyDirectory companies={data.companies} />
      </TabsContent>
    </Tabs>
  )
}
