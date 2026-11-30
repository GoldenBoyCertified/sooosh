import type { Metadata } from "next"
import { PageShell } from "@/components/common/page-shell"
import { Suspense } from "react"
import { ListSkeleton } from "@/components/common/list-skeleton"
import { NotificationsCenter } from "@/components/notifications/notifications-center"
import { ensureDefaultAlert, listAlerts, touchAlerts } from "@/lib/alerts/engine"
import { listNotifications } from "@/lib/alerts/notifications"
import { getSession, requireProfile } from "@/lib/auth/session"
import { getDb } from "@/lib/db"

export const metadata: Metadata = { title: "Notificaciones · Sooosh", robots: { index: false, follow: false } }

async function Center({ searchParams }: { searchParams: PageProps<"/notificaciones">["searchParams"] }) {
  const { user } = await requireProfile()
  const { tab } = await searchParams
  const db = getDb()
  // La sesión ya dice si la alerta inicial existe (casi nunca hace falta crearla); lo demás es independiente y se pide a la vez.
  if (!(await getSession())?.alertsSeeded) await ensureDefaultAlert(db, user.id).catch(() => false)
  // Abrir el centro de notificaciones cuenta como actividad: las alertas no se pausan por inactividad.
  const [notifications, alerts] = await Promise.all([listNotifications(db, user.id, 50), listAlerts(db, user.id), touchAlerts(db, user.id).catch(() => {})])
  return <NotificationsCenter notifications={notifications} alerts={alerts} initialTab={tab === "alertas" ? "alertas" : "notificaciones"} />
}

export default function NotificacionesPage(props: PageProps<"/notificaciones">) {
  return (
    <PageShell width="medium" title="Notificaciones" back={{ href: "/" }} className="gap-6">
      <Suspense fallback={<ListSkeleton />}>
        <Center searchParams={props.searchParams} />
      </Suspense>
    </PageShell>
  )
}
