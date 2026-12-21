// Solo notificaciones: no guarda nada en caché ni intercepta peticiones.
self.addEventListener("push", (event) => {
  let n = {}
  try { n = event.data.json() } catch {}
  event.waitUntil(self.registration.showNotification(n.title || "Sooosh", { body: n.body || "", icon: "/icons/icon-192.png", data: { url: n.url || "/" } }))
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || "/", self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil(clients.openWindow(url.href))
})
