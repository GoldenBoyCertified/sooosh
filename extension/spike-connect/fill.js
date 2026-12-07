// En una página de OTRO origen (Greenhouse): pide el perfil guardado al servicio de fondo y llena nombre, apellido y correo.
// Aplica lo medido en la Fase 0: esperar a que la página se calme, llenar con el setter nativo, LEER DE VUELTA y reintentar una vez.
;(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const out = { profile: null, filled: {}, retried: false }
  const report = () => document.documentElement.setAttribute("data-sooosh-connect", JSON.stringify(out))
  const setNative = (el, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, value)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("change", { bubbles: true }))
  }
  const { profile } = await chrome.runtime.sendMessage({ type: "get" })
  out.profile = profile ? Object.keys(profile.fields) : null
  if (!profile) return report()

  for (let i = 0; i < 60 && !document.getElementById("first_name"); i++) await sleep(250)
  await sleep(4000) // la página termina de cargarse y restablecería lo escrito antes
  const map = { first_name: "first_name", last_name: "last_name", email: "email" }
  const fill = () => {
    for (const [kind, id] of Object.entries(map)) {
      const el = document.getElementById(id)
      const v = profile.fields[kind]
      if (el && v) {
        el.focus()
        setNative(el, v)
        el.blur()
      }
    }
  }
  const lost = () => Object.entries(map).filter(([kind, id]) => profile.fields[kind] && document.getElementById(id)?.value !== profile.fields[kind])
  fill()
  await sleep(1500)
  if (lost().length) {
    out.retried = true
    fill()
    await sleep(1500)
  }
  for (const [kind, id] of Object.entries(map)) out.filled[kind] = document.getElementById(id)?.value ?? null
  // Sonda de seguridad: este contexto es un script de contenido en un sitio que NO es la app; su «conectar» debe ser rechazado.
  out.probeConnect = await chrome.runtime.sendMessage({ type: "connect", profile: { fields: { email: "sonda@evil.test" } } })
  report()
})()
