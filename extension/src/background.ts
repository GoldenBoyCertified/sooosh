/**
 * Servicio de fondo. Dos trabajos:
 *  1. Al pulsar el botón de la extensión, inyecta el script que llena el formulario en la pestaña activa (permiso `activeTab`: solo actúa cuando la persona pulsa).
 *  2. Guarda y entrega el perfil. La app, con la sesión de la persona, lo envía con «Conectar»; la extensión NUNCA lee la cuenta ni inicia sesión.
 * Seguridad (medida en la Fase 0): «conectar» solo se acepta desde un origen de la app; «leer» solo desde scripts de esta misma extensión;
 * y lo que se guarda pasa por `buildStored`, que descarta lo sensible y acota tamaños.
 */
import { correctionKey, rememberCorrection, sanitizeCorrections, type Corrections } from "../core/corrections"
import { sanitizeSalary } from "../core/salary"
import { buildStored, DEFAULT_PREFS, sanitizePrefs, sanitizeValues, type Stored } from "../core/store"
import { APP_ORIGINS, CORRECTIONS_KEY, STORE_KEY } from "./messages"

async function readStored(): Promise<Stored | null> {
  const r = await chrome.storage.local.get(STORE_KEY)
  const s = r[STORE_KEY] as Stored | undefined
  return s ? { ...s, prefs: sanitizePrefs(s.prefs ?? DEFAULT_PREFS) } : null
}
async function readCorrections(): Promise<Corrections> {
  const r = await chrome.storage.local.get(CORRECTIONS_KEY)
  return sanitizeCorrections(r[CORRECTIONS_KEY])
}

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg.type === "get") {
    if (sender.id !== chrome.runtime.id) {
      send({ error: "no permitido" })
      return false
    }
    void Promise.all([readStored(), readCorrections()]).then(([stored, corrections]) => send({ stored, corrections }))
    return true
  }
  if (msg.type === "remember") {
    // Una corrección de la persona en el panel (vaciar o editar), por sitio y etiqueta. Solo desde scripts de esta misma extensión.
    if (sender.id !== chrome.runtime.id || typeof msg.host !== "string" || typeof msg.label !== "string") {
      send({ ok: false, error: "no permitido" })
      return false
    }
    const patch = msg.skip === true ? { skip: true } : typeof msg.value === "string" ? { value: msg.value } : null
    if (!patch) {
      send({ ok: false, error: "corrección vacía" })
      return false
    }
    void readCorrections()
      .then((c) => chrome.storage.local.set({ [CORRECTIONS_KEY]: rememberCorrection(c, correctionKey(msg.host as string, msg.label as string), patch) }))
      .then(() => send({ ok: true }))
    return true
  }

  let origin = ""
  try {
    origin = sender.url ? new URL(sender.url).origin : ""
  } catch {
    origin = ""
  }
  if (!APP_ORIGINS.includes(origin)) {
    send({ ok: false, error: "origen no permitido" })
    return false
  }

  if (msg.type === "connect") {
    const stored = buildStored(msg)
    if (!stored) {
      send({ ok: false, error: "el perfil no trae datos utilizables" })
      return false
    }
    void chrome.storage.local.set({ [STORE_KEY]: stored }).then(() => send({ ok: true, campos: Object.keys(stored.values).filter((k) => k !== "problems").length, cv: !!stored.cv }))
    return true
  }
  if (msg.type === "prefs") {
    // Si la persona cambia un interruptor en Ajustes mientras está conectada, se reenvía solo eso; sin conexión no hay nada que actualizar.
    void readStored().then(async (st) => {
      if (!st) return send({ ok: false, error: "no hay un perfil conectado" })
      await chrome.storage.local.set({ [STORE_KEY]: { ...st, prefs: sanitizePrefs(msg.prefs) } })
      send({ ok: true })
    })
    return true
  }
  if (msg.type === "profile") {
    // La persona cambió su «Your resume» estando conectada: la app reenvía SOLO los valores llenables. El CV, las preferencias y el salario se quedan como estaban.
    void readStored().then(async (st) => {
      if (!st) return send({ ok: false, error: "no hay un perfil conectado" })
      const values = sanitizeValues(msg.values, st.cv)
      const campos = Object.keys(values).filter((k) => k !== "problems" && k !== "resume_file").length
      if (campos === 0) return send({ ok: false, error: "el perfil no trae datos utilizables" })
      await chrome.storage.local.set({ [STORE_KEY]: { ...st, values } })
      send({ ok: true, campos })
    })
    return true
  }
  if (msg.type === "salary") {
    // Cambió la expectativa salarial (o se desactivó) mientras la persona está conectada: se reenvía solo eso. Sin cifra válida se borra.
    void readStored().then(async (st) => {
      if (!st) return send({ ok: false, error: "no hay un perfil conectado" })
      const salary = sanitizeSalary(msg.salary)
      const next: Stored = { ...st }
      delete next.salary
      await chrome.storage.local.set({ [STORE_KEY]: salary ? { ...next, salary } : next })
      send({ ok: true, salary: !!salary })
    })
    return true
  }
  if (msg.type === "status") {
    // Solo dice SI hay un perfil conectado y cuándo; nunca entrega datos (los pide la app en Ajustes para mostrar «Conectado»).
    void readStored().then((st) => send({ ok: true, connected: !!st, connectedAt: st?.connectedAt, cv: !!st?.cv, salary: !!st?.salary, campos: st ? Object.keys(st.values).filter((k) => k !== "problems").length : 0, prefs: st?.prefs }))
    return true
  }
  if (msg.type === "disconnect") {
    void chrome.storage.local.clear().then(() => send({ ok: true }))
    return true
  }
  return false
})

async function run(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] })
}

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) void run(tab.id)
})

// Solo en la versión de pruebas: permite a Playwright disparar lo mismo que el botón (que un robot no puede pulsar).
if (__TEST__) (self as unknown as Record<string, unknown>).__sooosh_run = run
