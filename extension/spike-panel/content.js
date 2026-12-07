// Experimento descartable (Fase 0): un panel flotante en Shadow DOM con un campo de texto y un botón, para medir si la página lo deja vivo y utilizable.
// El Shadow DOM va en modo «open» solo para que Playwright pueda leerlo; el panel real usará «closed».
;(() => {
  const host = document.createElement("div")
  host.id = "sooosh-host"
  const shadow = host.attachShadow({ mode: "open" })
  shadow.innerHTML = `<style>:host{all:initial}.p{position:fixed;right:16px;bottom:16px;z-index:2147483647;font:14px/1.4 system-ui,sans-serif;color:#fafafa;background:#171717;border:1px solid #404040;border-radius:12px;padding:12px 16px;display:flex;gap:8px;align-items:center}button{font:inherit;color:#171717;background:#fafafa;border:0;border-radius:8px;padding:6px 12px;cursor:pointer}input{font:inherit;width:120px;color:#171717}</style><div class="p" id="p"><span>Panel de prueba</span><input id="i" placeholder="escribe"><button id="b">Aceptar</button></div>`
  document.documentElement.appendChild(host)
  // Greenhouse reconstruye el documento al terminar de cargar y elimina lo que no es suyo (medido el 7-dic-2026): si el panel se quita, se vuelve a colocar.
  // Es el mismo elemento, así que conserva su Shadow DOM y sus eventos.
  let reattached = 0
  const ensure = () => {
    if (host.isConnected) return
    ;(document.body || document.documentElement).appendChild(host)
    reattached++
    document.documentElement.setAttribute("data-sooosh-reattached", String(reattached))
  }
  new MutationObserver(ensure).observe(document, { childList: true, subtree: true })
  setInterval(ensure, 1000)
  let n = 0
  shadow.getElementById("b").addEventListener("click", () => {
    n++
    document.documentElement.setAttribute("data-sooosh-clicks", String(n))
  })
  document.documentElement.setAttribute("data-sooosh-panel", "1")
})()
