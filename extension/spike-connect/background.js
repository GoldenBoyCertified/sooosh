// Servicio de fondo: guarda el perfil SOLO con los tipos que se pueden llenar. Lo sensible (género, salario…) no se guarda aunque la app lo envíe:
// la extensión no puede llenar lo que nunca recibió. Además solo acepta «conectar» desde los orígenes de la app.
const APP_ORIGINS = ["http://localhost:3000", "https://sooosh.vercel.app"]
const FILL = ["full_name", "first_name", "last_name", "email", "phone", "country", "city", "location", "linkedin", "github", "twitter", "website", "current_company", "current_title"]

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg.type === "get") {
    // Lo piden los scripts de contenido de esta extensión (cualquier página donde se llene un formulario).
    chrome.storage.local.get("profile").then((r) => send({ profile: r.profile ?? null }))
    return true
  }
  const origin = sender.url ? new URL(sender.url).origin : ""
  if (!APP_ORIGINS.includes(origin)) {
    send({ ok: false, error: "origen no permitido" })
    return false
  }
  if (msg.type === "connect") {
    const fields = {}
    let dropped = 0
    for (const [k, v] of Object.entries(msg.profile?.fields ?? {})) {
      if (FILL.includes(k) && typeof v === "string" && v.length > 0 && v.length <= 300) fields[k] = v
      else dropped++
    }
    chrome.storage.local.set({ profile: { fields, connectedAt: new Date().toISOString() } }).then(() => send({ ok: true, stored: Object.keys(fields).length, dropped }))
    return true
  }
  if (msg.type === "disconnect") {
    chrome.storage.local.clear().then(() => send({ ok: true }))
    return true
  }
  return false
})
