/**
 * Lo que corre en la página de la empresa cuando la persona pulsa el botón de la extensión:
 *   etapa 1  espera a que la página se calme → encuentra el formulario → decide qué hacer con cada campo → llena → VERIFICA (lee de vuelta, reintenta una vez);
 *   etapa 2  muestra el panel de revisión: aceptar, editar o vaciar cada campo, aceptar casillas, ir al botón de enviar y, si la persona lo activó, enviar.
 * Reglas medidas en las Fases 0 a 2 (docs/INFORME-FASE-0-EXTENSION.md y docs/PLAN-EXTENSION-FORMULARIOS.md):
 *  - Llenar antes de que la página termine de cargarse se pierde: se espera a que el DOM esté quieto, se lee de vuelta y se reintenta una vez.
 *  - Nunca se pisa lo que la página ya tiene ni lo bloqueado; lo sensible no se toca; los widgets personalizados se dejan a la persona.
 *  - Los consentimientos solo se marcan cuando la persona pulsa «Aceptar» (o activó la preferencia `autoAccept` en Ajustes).
 *  - Se envía el formulario SOLO con un clic real de la persona en el botón «Enviar» del panel, y solo si activó `showSend` (decisión de Juan, 7-dic-2026).
 */
import { applyCorrections, type Corrections } from "../core/corrections"
import { detectAll } from "../core/detect"
import { findEmbeddedForms } from "../core/frames"
import { choiceOf, collectFields, shownValue, type RawField } from "../core/fields"
import { acceptConsent, applyPlanned, attachFile, chooseOption, chooseValues, clearField, downloadFile, fillCombobox, isConsentAccepted, readComboboxOptions, readBack, sameValue, setText, undoConsent } from "../core/fill"
import { planFill, type PlannedField } from "../core/plan"
import { normalizeGithub } from "../core/profile"
import { accepted, cleared, confirmItem, confirmSafe, edited, readiness, summaryOf, toItems, unaccepted, type ReviewItem } from "../core/review"
import { pickEnglishOption } from "../core/english"
import { pickRoot } from "../core/scope"
import { DEFAULT_PREFS, type Prefs, type Stored, type StoredCv } from "../core/store"
import { findCaptcha, findSubmit, goTo, hasCaptcha, submitNow, type SubmitCandidate } from "../core/submit"
import type { Outcome } from "../core/summary"
import { removePanel, renderPanel, setRing, type PanelHandlers, type PanelView } from "../panel/panel"

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Espera a que el DOM esté quieto un rato (la página termina de cargarse y, si no, restablecería lo escrito). */
function settle(quietMs = 1500, maxMs = 12000): Promise<void> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>
    const done = () => {
      mo.disconnect()
      resolve()
    }
    const mo = new MutationObserver(() => {
      clearTimeout(timer)
      timer = setTimeout(done, quietMs)
    })
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true })
    timer = setTimeout(done, quietMs)
    setTimeout(done, maxMs)
  })
}

function toFile(cv: StoredCv): File {
  const bin = atob(cv.base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new File([bytes], cv.name, { type: cv.mime })
}

/** ¿La página muestra este nombre de archivo (su propio widget de «archivo adjunto»)? El panel vive en un Shadow DOM, así que su texto no cuenta. */
function pageShowsFile(name: string): boolean {
  return (document.body?.textContent ?? "").toLowerCase().includes(name.toLowerCase())
}

/** El GitHub que la persona escribió en Ajustes, solo si «Your resume» no trae uno. */
function githubFromPrefs(stored: Stored): { github?: { value: string; handle: string } } {
  if (stored.values.github || !stored.prefs?.github) return {}
  const g = normalizeGithub(stored.prefs.github)
  return g ? { github: { value: g.url, handle: g.handle } } : {}
}

const entry = (f: RawField, p: PlannedField) => ({ key: p.key, label: f.label, kind: p.kind, required: p.required })

/** El elemento que la persona ve para este campo (un archivo suele estar oculto: se usa su contenedor). */
function visibleTarget(f: RawField): HTMLElement | null {
  const el = f.controls[0] as HTMLElement | undefined
  if (!el) return null
  const r = el.getBoundingClientRect?.()
  if (r && r.width > 0 && r.height > 0) return el
  return (el.closest("label, [class*=upload i], [class*=file i], div") as HTMLElement | null) ?? el
}

/** Pide algo al servicio de fondo con un límite de tiempo: en Manifest V3 puede estar dormido o reiniciándose, y sin límite el panel nunca aparecería. Un reintento. */
async function ask<T>(message: Record<string, unknown>, ms = 6000): Promise<T | undefined> {
  for (let i = 0; i < 2; i++) {
    const r = await Promise.race([chrome.runtime.sendMessage(message).catch(() => undefined), sleep(ms).then(() => "__tiempo__" as const)])
    if (r !== "__tiempo__") return r as T | undefined
  }
  throw new Error("La extensión no respondió. Vuelve a pulsar su botón.")
}

async function main(): Promise<void> {
  const res = await ask<{ stored?: Stored | null; corrections?: Corrections }>({ type: "get" })
  const stored = res?.stored
  const host = location.hostname
  const noHandlers: PanelHandlers = { confirm() {}, confirmSafe() {}, edit() {}, clear() {}, accept() {}, undoAccept() {}, goToField() {}, uploadFile() {}, loadChoices: async () => null, choose() {}, canDownload: () => false, downloadFile() {}, hover() {}, goToSubmit() {}, goToCaptcha() {}, send() {}, rescan() {}, close: removePanel }
  if (!stored) {
    renderPanel({ headline: "Aún no hay un perfil conectado.", lines: ["Abre Sooosh y pulsa «Conectar» para que pueda llenar formularios."], items: [], showSend: false, submit: { found: false, captcha: false } }, noHandlers)
    return
  }
  const prefs: Prefs = stored.prefs ?? DEFAULT_PREFS
  const loading = (headline: string, progress: number) => renderPanel({ headline, lines: [], items: [], showSend: false, submit: { found: false, captcha: false }, progress }, noHandlers)
  // Lo que tarda la lectura no se puede saber de antemano (depende de la página): el avance sube sin llegar a 55 % hasta que la página se asienta.
  let pct = 0
  loading("Leyendo el formulario…", pct)
  const ticker = setInterval(() => loading("Leyendo el formulario…", (pct += (55 - pct) * 0.08)), 150)
  await settle()
  clearInterval(ticker)
  loading("Llenando campos…", 60)

  const root = pickRoot(document)
  const fields = collectFields(root)
  const plan = applyCorrections(planFill(fields, { ...stored.values, ...githubFromPrefs(stored), salary: stored.salary, english: stored.prefs?.englishLevel }, detectAll(fields)), fields, res?.corrections ?? {}, host)
  const file = stored.cv ? toFile(stored.cv) : undefined

  // ---- etapa 1: llenar y verificar
  const outcomes: Outcome[] = []
  const written: { field: RawField; plan: PlannedField; outcome: Outcome }[] = []
  const combos: number[] = []
  plan.forEach((p, i) => {
    const f = fields[i]
    if (p.state !== "seguro" && p.state !== "revisa") {
      // Una casilla que ya está marcada en la página (la aceptó la persona antes, p. ej. al abrir el panel por segunda vez) no vuelve a pedir aceptación.
      if (p.state === "consentimiento" && isConsentAccepted(f)) {
        outcomes.push({ ...entry(f, p), state: "aceptada", reason: undefined })
        return
      }
      outcomes.push({ ...entry(f, p), state: p.state, reason: p.reason })
      return
    }
    if (p.combo) {
      // Desplegable personalizado con un valor ya definido por la persona (la moneda): se llena después, esperando a que la página muestre sus opciones.
      outcomes.push({ ...entry(f, p), state: "manual", reason: p.reason })
      combos.push(i)
      return
    }
    const r = applyPlanned(f, p, { file })
    const outcome: Outcome = r.ok ? { ...entry(f, p), state: p.state === "revisa" ? "lleno_revisa" : "lleno", reason: p.reason } : { ...entry(f, p), state: "no_pude", reason: r.reason }
    outcomes.push(outcome)
    if (r.ok) written.push({ field: f, plan: p, outcome })
  })
  for (const i of combos) {
    const p = plan[i]
    const level = stored.prefs?.englishLevel
    const r = await fillCombobox(fields[i].controls[0], p.pick === "english" && level ? (opts) => pickEnglishOption(level, opts) : (p.value ?? ""))
    if (r.ok && r.actual) p.value = r.actual // lo que quedó elegido, para mostrarlo
    outcomes[i] = r.ok ? { ...entry(fields[i], p), state: p.state === "revisa" ? "lleno_revisa" : "lleno", reason: p.reason } : { ...entry(fields[i], p), state: "manual", reason: `${r.reason}: elígela tú.` }
  }
  loading("Verificando…", 88)
  await sleep(1500)
  const lost = (w: (typeof written)[number]) => {
    // Un archivo adjuntado: muchas páginas (Greenhouse) lo suben, vacían o reemplazan el campo y muestran el nombre en su propio widget. Si la página muestra el archivo, está adjunto.
    if (w.field.type === "file" && file && pageShowsFile(file.name)) return false
    const el = w.field.controls[0]
    if (!el || !el.isConnected) return true
    if (w.field.type === "file") return ((el as HTMLInputElement).files?.length ?? 0) === 0
    return !sameValue(w.plan.kind, w.plan.value ?? "", readBack(el))
  }
  const retry = written.filter(lost)
  for (const w of retry) applyPlanned(w.field, w.plan, { file })
  if (retry.length) {
    loading("Verificando…", 95)
    await sleep(1000)
  }
  for (const w of retry) {
    if (lost(w)) {
      w.outcome.state = "no_pude"
      w.outcome.reason = "La página borró lo que escribí."
    }
  }

  // Algunos desplegables los elige la propia página al llenar otro campo (el país de Greenhouse, al escribir el teléfono internacional): se vuelven a leer.
  plan.forEach((p, i) => {
    const o = outcomes[i]
    const f = fields[i]
    if (o.state !== "manual" || !f.custom) return
    const shown = shownValue(f.controls[0])
    if (!shown) return
    const digits = shown.replace(/\D/g, "")
    const phone = (stored.values.phone?.value ?? "").replace(/\D/g, "")
    const country = stored.values.country?.value?.toLowerCase()
    const coherent = (p.kind === "phone_prefix" || p.kind === "country") && ((digits !== "" && phone.startsWith(digits)) || (!!country && shown.toLowerCase().includes(country)))
    p.value = shown
    o.state = coherent ? "lleno" : "lleno_revisa"
    o.reason = coherent ? "La página lo eligió al escribir tu teléfono." : "La página lo eligió por su cuenta: confirma que es el correcto."
  })

  // ---- etapa 2: la revisión
  let items: ReviewItem[] = toItems(plan, outcomes).map((it, i) => ({ ...it, choice: choiceOf(fields[i]) }))
  const byKey = new Map(fields.map((f) => [f.key, f]))
  const field = (key: string) => byKey.get(key)
  let notice: string | undefined
  // Sin formulario en esta página pero con uno embebido de una plataforma de empleo: la extensión no llena dentro de marcos ajenos; ofrece abrirlo en su pestaña.
  const embedded = fields.length < 3 ? findEmbeddedForms(document)[0] : undefined
  let link: { href: string; label: string } | undefined
  // La persona no tiene un CV conectado y el formulario pide un archivo: se dice desde el principio para que no se quede esperando que se adjunte.
  const notes: string[] = []
  if (!file && plan.some((p) => p.kind === "resume_file")) notes.push(NO_CV)
  if (!stored.salary && plan.some((p) => p.kind === "salary")) notes.push(NO_SALARY)
  if (notes.length) notice = notes.join(" ")
  if (embedded) {
    notice = "El formulario está dentro de otro marco de la página y ahí no puedo llenarlo."
    link = { href: embedded.href, label: `Abrir el formulario de ${embedded.host}` }
  }

  if (prefs.autoAccept) {
    for (const i of items.filter((x) => x.state === "consentimiento")) {
      const f = field(i.key)
      if (f && acceptConsent(f).ok) items = accepted(items, i.key)
    }
  }

  const findButton = (): SubmitCandidate | null => findSubmit(root) ?? findSubmit(document)
  const view = (): PanelView => {
    const s = summaryOf(items)
    const btn = findButton()
    return { headline: s.headline, lines: s.lines, items, showSend: prefs.showSend, submit: { found: !!btn, label: btn?.label, final: btn?.final, captcha: hasCaptcha(document), captchaVisible: findCaptcha(document) !== null }, notice, link }
  }
  const remember = (f: RawField, patch: { skip?: true; value?: string }) => void chrome.runtime.sendMessage({ type: "remember", host, label: f.label, ...patch })
  const show = () => renderPanel(view(), handlers)

  const handlers: PanelHandlers = {
    confirm: (key) => ((items = confirmItem(items, key)), show()),
    confirmSafe: () => ((items = confirmSafe(items)), show()),
    edit: (key, value) => {
      const f = field(key)
      const item = items.find((i) => i.key === key)
      if (!f || !item) return
      const el = f.controls[0]
      const ok = f.tag === "select" ? chooseOption(el, value) && sameValue(item.kind, value, readBack(el)) : setText(el, value) && sameValue(item.kind, value, readBack(el))
      if (!ok) {
        notice = `No pude escribir ese valor en «${f.label.slice(0, 40)}»: la página no lo tomó.`
        show()
        return
      }
      notice = undefined
      items = edited(items, key, value)
      remember(f, { value })
      show()
    },
    uploadFile: (key, file) => {
      const f = field(key)
      if (!f) return
      if (!attachFile(f.controls[0], file)) {
        notice = `No pude adjuntar ese archivo en «${f.label.slice(0, 40)}»: la página no lo tomó.`
        show()
        return
      }
      notice = undefined
      items = edited(items, key, file.name) // lo eligió la persona: queda lleno y confirmado (el archivo no se recuerda)
      show()
    },
    loadChoices: async (key) => {
      const f = field(key)
      const choice = items.find((i) => i.key === key)?.choice
      if (!f || !choice) return null
      if (!choice.lazy) return { options: choice.options, multiple: choice.multiple }
      const r = await readComboboxOptions(f.controls[0])
      if (r.options.length === 0) {
        // No se pudieron leer: sin campo de texto que no sirve, se lleva a la persona al campo para que lo llene ahí.
        notice = `No pude leer las opciones de «${f.label.slice(0, 40)}»: elígela tú en la página.`
        handlers.goToField(key)
        show()
        return null
      }
      return r
    },
    choose: (key, values) => {
      const f = field(key)
      if (!f) return
      void chooseValues(f, values).then((r) => {
        if (!r.ok) {
          notice = `No pude elegir esa opción en «${f.label.slice(0, 40)}»: ${r.reason ?? "la página no la tomó"}.`
        } else {
          notice = undefined
          items = edited(items, key, values.join(", "))
        }
        show()
      })
    },
    canDownload: (key) => !!file && items.find((i) => i.key === key)?.kind === "resume_file" && items.find((i) => i.key === key)?.value === file.name,
    downloadFile: (key) => {
      if (file && handlers.canDownload(key)) downloadFile(file)
    },
    clear: (key) => {
      const f = field(key)
      if (!f) return
      const r = clearField(f)
      if (!r.ok) {
        notice = `No pude vaciar «${f.label.slice(0, 40)}»: ${r.reason ?? "la página no lo dejó"}.`
        show()
        return
      }
      notice = undefined
      items = cleared(items, key)
      remember(f, { skip: true })
      show()
    },
    accept: (key) => {
      const f = field(key)
      if (!f) return
      if (acceptConsent(f).ok) {
        notice = undefined
        items = accepted(items, key)
      } else notice = `No pude marcar esa casilla: la página no lo dejó.`
      show()
    },
    undoAccept: (key) => {
      const f = field(key)
      if (f && undoConsent(f).ok) items = unaccepted(items, key)
      show()
    },
    goToField: (key) => {
      const t = field(key) && visibleTarget(field(key)!)
      if (!t) return
      t.scrollIntoView?.({ block: "center", behavior: "smooth" })
      setTimeout(() => {
        const r = t.getBoundingClientRect()
        setRing({ top: r.top, left: r.left, width: r.width, height: r.height })
        setTimeout(() => setRing(null), 1800)
      }, 350)
    },
    hover: (key) => {
      const t = key ? field(key) && visibleTarget(field(key)!) : null
      if (!t) return setRing(null)
      const r = t.getBoundingClientRect()
      setRing({ top: r.top, left: r.left, width: r.width, height: r.height })
    },
    goToSubmit: () => {
      const b = findButton()
      if (!b) return
      goTo(b)
      setTimeout(() => {
        const r = b.el.getBoundingClientRect()
        setRing({ top: r.top, left: r.left, width: r.width, height: r.height })
        setTimeout(() => setRing(null), 2500)
      }, 350)
    },
    goToCaptcha: () => {
      const c = findCaptcha(document)
      if (!c) return
      c.scrollIntoView?.({ block: "center", behavior: "smooth" })
      setTimeout(() => {
        const r = c.getBoundingClientRect()
        setRing({ top: r.top, left: r.left, width: r.width, height: r.height })
        setTimeout(() => setRing(null), 2500)
      }, 350)
    },
    send: (ev) => {
      // Solo con la preferencia activada, solo si lo obligatorio está listo y solo con un clic REAL de la persona (`isTrusted`).
      if (!prefs.showSend || !readiness(items).ready) return
      const target = findButton()
      if (!target) return
      const r = submitNow(target, ev)
      notice = r.ok ? "Pulsé «Enviar» por ti. Si la página pide algo más, te lo mostrará." : r.reason
      show()
    },
    rescan: () => {
      watcher?.disconnect()
      rerun()
    },
    close: () => {
      watcher?.disconnect()
      removePanel()
    },
  }
  show()

  // Formularios por pasos (Habi en Magneto, Workday…): si la página muestra campos que no estaban, se avisa y se ofrece leer de nuevo. No lee ni llena solo.
  const known = new Set(fields.map((f) => f.key))
  let timer: ReturnType<typeof setTimeout> | undefined
  const watcher = new MutationObserver((muts) => {
    if (muts.every((m) => (m.target as Element).closest?.("#sooosh-panel-host"))) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      const fresh = collectFields(pickRoot(document)).filter((f) => !known.has(f.key) && !f.hasValue)
      if (fresh.length === 0 || notice === NEW_FIELDS) return
      notice = NEW_FIELDS
      show()
    }, 1200)
  })
  // Si el botón de la barra vuelve a inyectar el script, el vigilante anterior se apaga.
  const g = window as unknown as { __sooosh_stop?: () => void }
  g.__sooosh_stop?.()
  g.__sooosh_stop = () => watcher.disconnect()
  watcher.observe(document.documentElement, { childList: true, subtree: true })
}

const NO_SALARY = "Hay una pregunta de salario y no tengo tu expectativa: actívala en Ajustes → Expectativa salarial y pulsa «Conectar»."
const NO_CV = "No hay un CV conectado, así que no voy a adjuntar ninguno. Sube tu CV en Sooosh, pulsa «Conectar» en Ajustes y vuelve a leer."
const NEW_FIELDS = "La página mostró campos nuevos. Pulsa «Leer de nuevo» (⟳) para llenarlos."
function rerun(): void {
  w.__sooosh_running = false
  start()
}

const w = window as unknown as { __sooosh_running?: boolean }
function start(): void {
  if (w.__sooosh_running) return
  w.__sooosh_running = true
  main()
    .catch((e) =>
      renderPanel({ headline: "No pude leer este formulario.", lines: [String(e instanceof Error ? e.message : e).slice(0, 160)], items: [], showSend: false, submit: { found: false, captcha: false } }, {
        confirm() {}, confirmSafe() {}, edit() {}, clear() {}, accept() {}, undoAccept() {}, goToField() {}, uploadFile() {}, loadChoices: async () => null, choose() {}, canDownload: () => false, downloadFile() {}, hover() {}, goToSubmit() {}, goToCaptcha() {}, send() {}, rescan() {}, close: removePanel,
      }),
    )
    .finally(() => {
      w.__sooosh_running = false
    })
}

start()
