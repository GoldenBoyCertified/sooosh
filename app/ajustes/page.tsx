import type { Metadata } from "next"
import { Suspense } from "react"
import { PageShell } from "@/components/common/page-shell"
import { ListSkeleton } from "@/components/common/list-skeleton"
import { SettingsContent } from "@/components/settings/settings-content"

export const metadata: Metadata = { title: "Ajustes · Sooosh", robots: { index: false, follow: false } }

export default function AjustesPage() {
  return (
    <PageShell width="wide" title="Ajustes" back={{ href: "/" }}>
      <Suspense fallback={<ListSkeleton />}>
        <SettingsContent />
      </Suspense>
    </PageShell>
  )
}
