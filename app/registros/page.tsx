import type { Metadata } from "next"
import { Suspense } from "react"
import { ListSkeleton } from "@/components/common/list-skeleton"
import { PageShell } from "@/components/common/page-shell"
import { RunLog } from "@/components/logs/run-log"
import { requireProfile } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { listRunLog } from "@/lib/sources/run-log"

export const metadata: Metadata = { title: "Registros · Sooosh", robots: { index: false, follow: false } }

async function Runs() {
  await requireProfile()
  return <RunLog runs={await listRunLog(getDb())} />
}

export default function RegistrosPage() {
  return (
    <PageShell width="medium" title="Registros" back={{ href: "/" }} className="gap-6">
      <p className="text-sm text-muted-foreground">Cada actualización de ofertas de los últimos 15 días: cuándo corrió, qué trajo de cada fuente, cuánto tardó y los errores.</p>
      <Suspense fallback={<ListSkeleton />}>
        <Runs />
      </Suspense>
    </PageShell>
  )
}
