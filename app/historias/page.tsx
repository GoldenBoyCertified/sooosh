import type { Metadata } from "next"
import { Suspense } from "react"
import { PageLoader } from "@/components/common/page-loader"
import { PageShell } from "@/components/common/page-shell"
import { StoriesManager } from "@/components/stories/stories-manager"
import { requireProfile } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { getAccountStories } from "@/lib/stories/account"

export const metadata: Metadata = { title: "Banco de historias · Sooosh", robots: { index: false, follow: false } }

async function Stories() {
  const { user } = await requireProfile()
  const stories = await getAccountStories(getDb(), user.id)
  return <StoriesManager initial={stories} />
}

export default function HistoriasPage() {
  return (
    <PageShell width="medium" title="Banco de historias" back={{ href: "/ajustes/perfil", text: "Perfil" }} className="gap-6">
      <p className="text-sm text-muted-foreground">Tus logros reales, con tus palabras. Sirven para responder las preguntas abiertas de las postulaciones («tu mayor logro», «algo que construiste») sin inventar nada.</p>
      <Suspense fallback={<PageLoader />}>
        <Stories />
      </Suspense>
    </PageShell>
  )
}
