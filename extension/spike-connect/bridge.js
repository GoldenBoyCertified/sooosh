// Puente en el ORIGEN DE LA APP (solo ahí se inyecta). La app, al pulsar «Conectar», hace window.postMessage({ source: "sooosh-app", … }).
// Solo se aceptan mensajes de la propia página (mismo origen y misma ventana): un iframe de otro origen no pasa.
window.addEventListener("message", (e) => {
  if (e.source !== window || e.origin !== location.origin) return
  const m = e.data
  if (!m || m.source !== "sooosh-app" || (m.type !== "connect" && m.type !== "disconnect")) return
  chrome.runtime.sendMessage(m.type === "connect" ? { type: "connect", profile: m.profile } : { type: "disconnect" }, (r) => {
    window.postMessage({ source: "sooosh-ext", type: m.type === "connect" ? "connected" : "disconnected", ok: !!r?.ok, stored: r?.stored, dropped: r?.dropped }, location.origin)
  })
})
