// Notificaciones y página «Sin conexión». No guarda ofertas ni datos de personas en caché: solo la página estática /offline.html, que se muestra si una navegación falla por falta de internet.
const OFFLINE = "/offline.html"
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open("sooosh-offline-v1").then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()))
})
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim())
})
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE).then((r) => r || Response.error())))
})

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
