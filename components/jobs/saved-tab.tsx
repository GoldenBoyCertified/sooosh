"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ExternalLinkIcon } from "lucide-react"
import { toast } from "sonner"
import { JobCard } from "@/components/jobs/job-card"
import { Button, buttonVariants } from "@/components/ui/button"
import { Item } from "@/components/ui/item"
import { PillTabsList, PillTabsTrigger } from "@/components/pill-tabs"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { useMarks } from "@/lib/profile/job-marks"
import type { RankedJob } from "@/lib/jobs/rank"
import type { CompanyCard } from "@/lib/sources/directory"

const GRID = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"

/** Pestaña «Guardados»: las empresas que sigues y las ofertas que marcaste en el buscador. */
export function SavedTab() {
  const marks = useMarks()
  const [companies, setCompanies] = useState<CompanyCard[] | null>(null)
  const [fetched, setFetched] = useState<{ key: string; jobs: RankedJob[] } | null>(null)
  const [error, setError] = useState("")
  const savedKey = marks.saved.slice(-100).join(",")

  useEffect(() => {
    let alive = true
    fetch("/api/companies")
      .then(async (r) => {
        const d = (await r.json()) as { companies?: CompanyCard[]; error?: string }
        if (!r.ok || !d.companies) throw new Error(d.error)
        if (alive) setCompanies(d.companies)
      })
      .catch(() => alive && setError("No se pudieron leer tus empresas."))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!savedKey) return
    let alive = true
    fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ region: "LATAM", savedIds: savedKey.split(",") }) })
      .then(async (r) => {
        const d = (await r.json()) as { jobs?: RankedJob[] }
        if (!r.ok || !d.jobs) throw new Error()
        if (alive) setFetched({ key: savedKey, jobs: d.jobs })
      })
      .catch(() => alive && setError("No se pudieron leer tus ofertas guardadas."))
    return () => {
      alive = false
    }
  }, [savedKey])

  async function unfollow(c: CompanyCard) {
    const res = await fetch(`/api/companies?id=${c.id}`, { method: "DELETE" }).catch(() => null)
    if (!res?.ok) return void toast.error("No pudimos quitarla. Inténtalo de nuevo.")
    setCompanies((list) => list?.filter((x) => x.id !== c.id) ?? null)
  }

  const jobs = !savedKey ? [] : fetched?.key === savedKey ? fetched.jobs : null
  return (
    <Tabs defaultValue="ofertas" className="gap-2">
      <PillTabsList>
        <PillTabsTrigger value="ofertas">Ofertas{jobs ? ` · ${jobs.length}` : ""}</PillTabsTrigger>
        <PillTabsTrigger value="empresas">Empresas{companies ? ` · ${companies.length}` : ""}</PillTabsTrigger>
      </PillTabsList>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <TabsContent value="empresas" className="flex flex-col gap-2">
        {companies?.length === 0 && <p className="text-sm text-muted-foreground">Aún no sigues ninguna. Usa «Agregar».</p>}
        {!!companies?.length && (
          <ul className={GRID}>
            {companies.map((c) => (
              <li key={c.id} className="min-w-0">
                <Item variant="outline" className="h-full flex-col items-stretch gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col leading-snug">
                      <h3 className="truncate text-sm font-medium">{c.name}</h3>
                      <p className="truncate text-xs text-muted-foreground">{c.platform}</p>
                    </div>
                    <span className="shrink-0 text-lg font-medium">
                      {c.offers}
                      <span className="pl-1 text-xs font-normal text-muted-foreground">{c.offers === 1 ? "oferta" : "ofertas"}</span>
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{c.countries.map((x) => `${x.name} ${x.n}`).join(" · ") || "Sin ofertas activas"}</p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    {c.url && (
                      <a href={c.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm", className: "pointer-coarse:h-11" })}>
                        <ExternalLinkIcon data-icon="inline-start" aria-hidden />
                        <span className="truncate">Abrir</span>
                      </a>
                    )}
                    <Button variant="ghost" size="sm" className="pointer-coarse:h-11" onClick={() => void unfollow(c)}>
                      Dejar de seguir
                    </Button>
                  </div>
                </Item>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
      <TabsContent value="ofertas" className="flex flex-col gap-2">
        {jobs?.length === 0 && <p className="text-sm text-muted-foreground">Guarda una oferta y aparecerá aquí.</p>}
        <Link href="/mis-ofertas" className={buttonVariants({ variant: "ghost", size: "sm", className: "w-fit pointer-coarse:h-11" })}>
          <span className="truncate">Las guardadas por enlace</span>
        </Link>
        {!!jobs?.length && (
          <ul className={GRID}>
            {jobs.map((j) => (
              <JobCard key={j.id} job={j} saved />
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  )
}
