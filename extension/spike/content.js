// Experimento de la Fase 0 (descartable). Mide en un formulario REAL de React (Greenhouse), con valores de PRUEBA y sin enviar nada:
//  1) si un panel en Shadow DOM se ve y conserva su estilo bajo el CSS de la página;
//  2) si un valor puesto con el setter nativo + eventos SOBREVIVE a un nuevo dibujado de React, frente a un simple `el.value = …`
//     (un campo controlado repone su estado si React no se enteró del cambio);
//  3) si el desplegable de país se llena eligiendo la opción con el TECLADO o con el CLIC (se mide el valor mostrado, no el texto escrito).
// Escribe el resultado en un atributo del <html> para que Playwright lo lea.
;(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const out = {}
  const report = () => document.documentElement.setAttribute("data-sooosh-spike", JSON.stringify(out))

  const waitFor = async (sel, ms = 15000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < ms) {
      const el = document.querySelector(sel)
      if (el) return el
      await sleep(250)
    }
    return null
  }
  const setNative = (el, value) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("change", { bubbles: true }))
  }

  // Hipótesis: el campo aparece antes de que React termine de cargarse y luego lo REEMPLAZA por otro; lo escrito en el viejo se pierde.
  // Se guardan las referencias tempranas, se espera a que la página se calme (sin cambios en el DOM) y se vuelve a buscar cada campo.
  const waitStable = (quietMs = 1500, maxMs = 12000) =>
    new Promise((resolve) => {
      let timer
      const done = () => {
        mo.disconnect()
        resolve(Date.now() - t0)
      }
      const t0 = Date.now()
      const mo = new MutationObserver(() => {
        clearTimeout(timer)
        timer = setTimeout(done, quietMs)
      })
      mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true })
      timer = setTimeout(done, quietMs)
      setTimeout(done, maxMs)
    })
  const early = { first: await waitFor("#first_name"), last: await waitFor("#last_name"), email: await waitFor("#email") }
  if (!early.first || !early.last || !early.email) {
    out.error = "sin campos"
    return report()
  }
  const waitedMs = await waitStable()
  const first = document.getElementById("first_name")
  const last = document.getElementById("last_name")
  const email = document.getElementById("email")
  out.hydration = { waitedForQuietMs: waitedMs, earlyFirstStillConnected: early.first.isConnected, earlyFirstIsSameNode: early.first === first }

  // 1) Panel en Shadow DOM
  const host = document.createElement("div")
  host.id = "sooosh-host"
  const shadow = host.attachShadow({ mode: "open" })
  shadow.innerHTML = `<style>:host{all:initial}.p{position:fixed;right:16px;bottom:16px;z-index:2147483647;font:14px/1.4 system-ui,sans-serif;color:#fafafa;background:#171717;border:1px solid #404040;border-radius:12px;padding:12px 16px}</style><div class="p" id="p">Panel de prueba</div>`
  document.documentElement.appendChild(host)
  const p = shadow.getElementById("p")
  const cs = getComputedStyle(p)
  const r = p.getBoundingClientRect()
  out.panel = { fontSize: cs.fontSize, color: cs.color, background: cs.backgroundColor, visible: r.width > 0 && r.height > 0, onTop: document.elementFromPoint(r.x + 5, r.y + 5) === host }

  // 2) ¿React se enteró? Se llena de las dos formas y luego se fuerza un nuevo dibujado cambiando otro campo.
  first.focus()
  setNative(first, "PruebaNativo")
  first.blur()
  last.focus()
  last.value = "PruebaSimple"
  last.blur()
  const before = { native: first.value, naive: last.value }
  email.focus()
  setNative(email, "prueba@example.com")
  email.blur()
  await sleep(1000)
  out.react = {
    before,
    after: { native: first.value, naive: last.value },
    nativeSurvived: first.value === "PruebaNativo",
    naiveSurvived: last.value === "PruebaSimple",
  }

  // El arnés lee aquí el estado de React (desde el mundo de la página) y da la señal para seguir con el desplegable.
  document.documentElement.setAttribute("data-sooosh-phase1", JSON.stringify(out.react))
  for (let i = 0; i < 80 && !document.documentElement.hasAttribute("data-sooosh-go"); i++) await sleep(250)

  // 3) Desplegable de país (react-select)
  const attempt = async (how) => {
    const combo = document.querySelector("#country") || document.querySelector("input[role=combobox]")
    if (!combo) return "sin desplegable"
    combo.focus()
    combo.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
    // Como un teclado real: carácter por carácter, con keydown, beforeinput, input de tipo texto y keyup.
    let typed = ""
    for (const ch of "Colombia") {
      combo.dispatchEvent(new KeyboardEvent("keydown", { key: ch, bubbles: true, cancelable: true }))
      combo.dispatchEvent(new InputEvent("beforeinput", { data: ch, inputType: "insertText", bubbles: true, cancelable: true }))
      typed += ch
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(combo, typed)
      combo.dispatchEvent(new InputEvent("input", { data: ch, inputType: "insertText", bubbles: true }))
      combo.dispatchEvent(new KeyboardEvent("keyup", { key: ch, bubbles: true }))
      await sleep(40)
    }
    await sleep(700)
    const opts = Array.from(document.querySelectorAll("[role=option]"))
    const opt = opts.find((o) => /^colombia$/i.test((o.textContent || "").trim())) || opts.find((o) => /colombia/i.test(o.textContent || ""))
    if (how === "teclado") {
      const ev = (type) => new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true })
      combo.dispatchEvent(ev("keydown"))
      combo.dispatchEvent(ev("keyup"))
    } else if (opt) {
      opt.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
      opt.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }))
      opt.click()
    }
    await sleep(700)
    // La señal de éxito real (medida con teclado real): el contenedor de valor muestra el prefijo («+57»).
    const vc = combo.closest("[class*=select__control]")?.querySelector("[class*=value-container]")
    const shown = (vc?.textContent || "").trim()
    // El valor mostrado puede ser solo el prefijo («+57») o una bandera: se mira el texto de los ancestros cercanos.
    let box = combo
    for (let i = 0; i < 3 && box.parentElement; i++) box = box.parentElement
    const around = (box.textContent || "").replace(/\s+/g, " ").trim()
    return { optionsFound: opts.length, optionText: opt ? (opt.textContent || "").trim().slice(0, 30) : null, shown, around: around.slice(0, 90), kept: /colombia|\+57/i.test(shown + " " + around.replace(/option.*$/i, "")) }
  }
  out.combobox = { teclado: await attempt("teclado") }
  if (!out.combobox.teclado.kept) out.combobox.clic = await attempt("clic")
  report()
})()
