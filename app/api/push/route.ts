import { NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { isPushEndpoint, notifyUser, removeSubscription, saveSubscription, vapidKeys } from "@/lib/push"

const Sub = z.object({ endpoint: z.string().max(1000).refine(isPushEndpoint), keys: z.object({ p256dh: z.string().min(40).max(200), auth: z.string().min(10).max(100) }) })
const denied = () => NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
const bad = () => NextResponse.json({ error: "Este navegador no es compatible." }, { status: 400 })

export async function GET() {
  return (await getCurrentUser()) ? NextResponse.json({ publicKey: vapidKeys().publicKey }) : denied()
}

/** Guarda este dispositivo y le manda una notificación de prueba. */
export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return denied()
  const body = Sub.safeParse(await request.json().catch(() => null))
  if (!body.success) return bad()
  const db = getDb()
  await saveSubscription(db, user.id, { endpoint: body.data.endpoint, ...body.data.keys })
  await notifyUser(db, user.id, { title: "Notificaciones activadas ✅", body: "Aquí verás las ofertas que guardes.", url: "/ofertas?tab=guardados" })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return denied()
  const body = z.object({ endpoint: z.string().max(1000) }).safeParse(await request.json().catch(() => null))
  if (!body.success) return bad()
  await removeSubscription(getDb(), user.id, body.data.endpoint)
  return NextResponse.json({ ok: true })
}
