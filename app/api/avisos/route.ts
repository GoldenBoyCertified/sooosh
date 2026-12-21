import { NextResponse } from "next/server"
import { z } from "zod"
import { cachedMatchingJobs } from "@/lib/alerts/cached"
import { ensureDefaultAlert, getAlert, listAlerts, takeUnseen, touchAlerts } from "@/lib/alerts/engine"
import { listNotifications, markAlertNotificationsRead } from "@/lib/alerts/notifications"
import { getCurrentUser, getSession } from "@/lib/auth/session"
import { getDb } from "@/lib/db"

/**
 * La vista «Avisos»: notificaciones y alertas de la persona. Con `?alerta=ID` devuelve, en cambio, las ofertas abiertas que cumplen esa alerta y cuáles son
 * nuevas desde la última visita (abrirla la deja leída y cuenta como actividad: no se pausa por inactividad).
 */
export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const db = getDb()
  try {
    const id = new URL(request.url).searchParams.get("alerta")
    if (id) {
      if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Alerta no válida." }, { status: 400 })
      const alert = await getAlert(db, user.id, id)
      if (!alert) return NextResponse.json({ error: "Esa alerta ya no existe." }, { status: 404 })
      const [unseen, jobs] = await Promise.all([
        takeUnseen(db, id).catch(() => new Set<string>()),
        cachedMatchingJobs(alert.filters, 100),
        touchAlerts(db, user.id, id).catch(() => {}),
        markAlertNotificationsRead(db, user.id, id).catch(() => {}),
      ])
      return NextResponse.json({ jobs, unseen: [...unseen] }, { headers: { "Cache-Control": "no-store" } })
    }
    if (!(await getSession())?.alertsSeeded) await ensureDefaultAlert(db, user.id).catch(() => false)
    const [notifications, alerts] = await Promise.all([listNotifications(db, user.id, 50), listAlerts(db, user.id), touchAlerts(db, user.id).catch(() => {})])
    return NextResponse.json({ notifications, alerts }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[avisos]", e)
    return NextResponse.json({ error: "No se pudieron leer tus avisos." }, { status: 502 })
  }
}
