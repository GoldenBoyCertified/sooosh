import type { Metadata } from "next"
import { Suspense } from "react"
import { ExternalLinkIcon } from "lucide-react"
import { ListSkeleton } from "@/components/common/list-skeleton"
import { PageShell } from "@/components/common/page-shell"
import { CompanyDirectory } from "@/components/sources/company-directory"
import { Item } from "@/components/ui/item"
import { buttonVariants } from "@/components/ui/button"
import { requireProfile } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { companyDirectory } from "@/lib/sources/directory"
import { sourceStatuses } from "@/lib/sources/status"

export const metadata: Metadata = { title: "Fuentes · Sooosh", robots: { index: false, follow: false } }

async function Sources() {
  await requireProfile()
  const db = getDb()
  const [all, companies] = await Promise.all([sourceStatuses(db), companyDirectory(db)])
  const portals = all.filter((s) => s.id !== "companies")
  return (
    <>
      <section className="flex flex-col gap-2" aria-label="Portales y plataformas">
        <h2 className="text-base font-medium">Portales y plataformas ({portals.length})</h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {portals.map((s) => (
            <li key={s.id} className="min-w-0">
              <Item variant="outline" className="h-full flex-col items-stretch gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col leading-snug">
                    <h3 className="truncate text-sm font-medium">{s.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {s.kind} · cada {s.everyHours} h
                    </p>
                  </div>
                  <span className="shrink-0 text-lg font-medium">
                    {s.activeOffers}
                    <span className="pl-1 text-xs font-normal text-muted-foreground">{s.activeOffers === 1 ? "oferta" : "ofertas"}</span>
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{s.description}</p>
                <p className="text-xs text-muted-foreground">
                  {s.stats.countries.map((c) => `${c.name} ${c.n}`).join(" · ") || "Sin ofertas activas"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.lastOkAt ? `Leída el ${new Date(s.lastOkAt).toLocaleDateString("es", { day: "numeric", month: "short", timeZone: "America/Bogota" })}` : "Aún sin leer"} · {s.stats.new48} nuevas (48 h)
                </p>
                {s.home && (
                  <a href={s.home} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm", className: "mt-auto w-fit pointer-coarse:h-11" })}>
                    <ExternalLinkIcon data-icon="inline-start" aria-hidden />
                    <span className="truncate">Visitar</span>
                  </a>
                )}
              </Item>
            </li>
          ))}
        </ul>
      </section>
      <CompanyDirectory companies={companies} />
    </>
  )
}

export default function FuentesPage() {
  return (
    <PageShell width="wide" title="Fuentes" back={{ href: "/" }} className="gap-6">
      <Suspense fallback={<ListSkeleton />}>
        <Sources />
      </Suspense>
    </PageShell>
  )
}
