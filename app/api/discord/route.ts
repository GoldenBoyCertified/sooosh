import { after } from "next/server"
import { RATE_PER_MINUTE } from "@/lib/auth/api-policy"
import { createSharedLimiter } from "@/lib/auth/shared-limit"
import { getDb } from "@/lib/db"
import { linkDiscord, userOfDiscord } from "@/lib/discord/links"
import { handleInteraction, type DiscordDeps, type Interaction } from "@/lib/discord/interactions"
import { verifyDiscord } from "@/lib/discord/verify"
import { addLink } from "@/lib/offer/add-link"
import { summarizeAdd } from "@/lib/offer/add-summary"

export const maxDuration = 60

const limiter = createSharedLimiter()

/** La dirección de interacciones de la app de Discord «Guardar en Sooosh». Sin sesión: toda petición se valida con la firma de Discord (Ed25519) ANTES de mirar el contenido. */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?"
  if (!(await limiter(`ip:${ip}`, RATE_PER_MINUTE.general)).ok) return new Response("Demasiadas peticiones.", { status: 429 })
  const raw = await request.text()
  if (raw.length > 100_000 || !verifyDiscord(process.env.DISCORD_PUBLIC_KEY, request.headers.get("x-signature-ed25519"), request.headers.get("x-signature-timestamp"), raw)) {
    return new Response("Firma no válida.", { status: 401 })
  }
  let body: Interaction
  try {
    body = JSON.parse(raw) as Interaction
  } catch {
    return new Response("Cuerpo no válido.", { status: 400 })
  }
  const db = getDb()
  const deps: DiscordDeps = {
    userOfDiscord: (id) => userOfDiscord(db, id),
    link: (id, key) => linkDiscord(db, id, key),
    save: async (userId, url) => summarizeAdd(await addLink(userId, { url })),
    followUp: async (app, token, content) => {
      await fetch(`https://discord.com/api/v10/webhooks/${encodeURIComponent(app)}/${encodeURIComponent(token)}/messages/@original`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) }).catch(() => {})
    },
    later: (job) => after(job),
  }
  return Response.json(await handleInteraction(body, deps), { headers: { "Cache-Control": "no-store" } })
}

export function GET() {
  return new Response("Usa POST.", { status: 405, headers: { Allow: "POST" } })
}
