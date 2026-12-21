/**
 * La app de Discord «Guardar en Sooosh» (app de usuario, Juan 21-dic-2026): clic derecho sobre un mensaje → Apps → «Guardar en Sooosh». Discord manda la interacción
 * a `/api/discord`; aquí se decide la respuesta. Solo actúa cuando la persona lo pide sobre UN mensaje (nunca lee canales) y de ese mensaje solo toma los ENLACES:
 * no se guarda el texto, el autor ni nada más del mensaje.
 */
export const COMMAND_NAME = "Guardar en Sooosh"
export const MODAL_ID = "vincular"
/** Respuestas solo visibles para quien usó la orden (bandera EPHEMERAL). */
const PRIVATE = 64
export const MAX_LINKS = 3
export const KEY_LENGTH = 46 // `sk_` + 43

type Component = { type?: number; custom_id?: string; value?: string; components?: Component[] }
export type Interaction = {
  type: number
  application_id?: string
  token?: string
  member?: { user?: { id?: string } }
  user?: { id?: string }
  data?: { name?: string; type?: number; target_id?: string; custom_id?: string; resolved?: { messages?: Record<string, { content?: string; embeds?: { url?: string }[] }> }; components?: Component[] }
}

export interface DiscordDeps {
  userOfDiscord(discordId: string): Promise<string | null>
  link(discordId: string, key: string): Promise<boolean>
  save(userId: string, url: string): Promise<{ ok: boolean; mensaje: string; titulo?: string; yaLaTenias?: boolean }>
  /** Edita la respuesta diferida (Discord da 15 minutos para hacerlo). */
  followUp(applicationId: string, token: string, content: string): Promise<void>
  /** Corre el trabajo largo después de responder (en Vercel: `after`). */
  later(job: () => Promise<void>): void
}

const say = (content: string) => ({ type: 4, data: { content, flags: PRIVATE } })

/** Los enlaces de un mensaje (en el texto y en las vistas previas), sin los de Discord mismo, sin repetir y con tope. */
export function linksOf(message: { content?: string; embeds?: { url?: string }[] } | undefined): string[] {
  const found = [...(message?.content ?? "").matchAll(/https?:\/\/[^\s<>"'|]+/gi)].map((m) => m[0].replace(/[).,;>]+$/, "")).concat((message?.embeds ?? []).map((e) => e.url ?? "").filter(Boolean))
  const out: string[] = []
  for (const u of found) {
    let host = ""
    try {
      host = new URL(u).hostname
    } catch {
      continue
    }
    if (u.length > 1200 || /(^|\.)(discord\.com|discordapp\.com|discordapp\.net|discord\.gg|tenor\.com|giphy\.com)$/i.test(host)) continue
    if (!out.includes(u)) out.push(u)
    if (out.length >= MAX_LINKS) break
  }
  return out
}

const discordId = (i: Interaction) => i.member?.user?.id ?? i.user?.id ?? null

export async function handleInteraction(i: Interaction, deps: DiscordDeps): Promise<unknown> {
  if (i.type === 1) return { type: 1 } // PING: así Discord comprueba que la dirección es nuestra
  const who = discordId(i)
  if (!who) return say("No pude saber quién eres. Inténtalo de nuevo.")

  if (i.type === 5 && i.data?.custom_id === MODAL_ID) {
    const key = (i.data.components?.[0]?.components?.[0]?.value ?? "").trim()
    if (key.length !== KEY_LENGTH || !(await deps.link(who, key))) return say("Esa clave no vale. Créala en Sooosh, en Ajustes → «Guardar desde Compartir».")
    return say(`✅ Vinculado. Ahora haz clic derecho sobre un mensaje con una oferta → Apps → «${COMMAND_NAME}».`)
  }

  if (i.type === 2 && i.data?.type === 3 && i.data.name === COMMAND_NAME) {
    const userId = await deps.userOfDiscord(who)
    if (!userId) {
      return { type: 9, data: { custom_id: MODAL_ID, title: "Vincula tu cuenta de Sooosh", components: [{ type: 1, components: [{ type: 4, custom_id: "clave", label: "Tu clave de «Guardar desde Compartir»", style: 1, min_length: KEY_LENGTH, max_length: KEY_LENGTH, required: true, placeholder: "sk_…" }] }] } }
    }
    const message = i.data.resolved?.messages?.[i.data.target_id ?? ""]
    const links = linksOf(message)
    if (!links.length) return say("No encontré un enlace de oferta en ese mensaje.")
    if (!i.application_id || !i.token) return say("No se pudo responder. Inténtalo de nuevo.")
    const { application_id: app, token } = i
    deps.later(async () => {
      const lines: string[] = []
      for (const url of links) {
        const r: { ok: boolean; mensaje: string; titulo?: string } = await deps.save(userId, url).catch(() => ({ ok: false, mensaje: "No se pudo guardar." }))
        lines.push(`${r.ok ? "✅" : "⚠️"} ${r.titulo ? `${r.titulo} — ` : ""}${r.mensaje}`)
      }
      await deps.followUp(app, token, lines.join("\n").slice(0, 1800))
    })
    return { type: 5, data: { flags: PRIVATE } } // «Sooosh está pensando…» (solo lo ve quien la usó)
  }
  return say("No entiendo esa orden.")
}
