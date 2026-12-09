/**
 * Puente en el ORIGEN DE LA APP (solo ahí se inyecta; ver manifest). La app, al pulsar «Conectar», envía el perfil con
 * `window.postMessage({ source: "sooosh-app", type: "connect", values, cv, prefs })`; también «disconnect», «prefs» y «salary» (cambian solo eso en quien ya está conectado; «salary» vacío la borra) y «status» (solo dice si hay un perfil conectado, nunca lo entrega). Solo se aceptan mensajes de la propia página
 * (misma ventana y mismo origen): un iframe de otro origen no pasa (probado en la Fase 0). El servicio de fondo vuelve a comprobar el origen y sanea los datos.
 */
window.addEventListener("message", (e) => {
  if (e.source !== window || e.origin !== location.origin) return
  const m = e.data as { source?: string; type?: string; values?: unknown; cv?: unknown; prefs?: unknown; salary?: unknown } | null
  if (!m || m.source !== "sooosh-app" || (m.type !== "connect" && m.type !== "disconnect" && m.type !== "status" && m.type !== "prefs" && m.type !== "salary")) return
  const payload = m.type === "connect" ? { type: "connect", values: m.values, cv: m.cv, prefs: m.prefs, salary: m.salary } : m.type === "prefs" ? { type: "prefs", prefs: m.prefs } : m.type === "salary" ? { type: "salary", salary: m.salary } : { type: m.type }
  void chrome.runtime.sendMessage(payload).then((r) => {
    window.postMessage({ source: "sooosh-ext", type: m.type === "connect" ? "connected" : m.type === "status" ? "status" : m.type === "prefs" ? "prefs" : m.type === "salary" ? "salary" : "disconnected", ...(r as object) }, location.origin)
  })
})
