/**
 * Servicio de fondo. Dos trabajos:
 *  1. Al pulsar el botón de la extensión, inyecta el script que llena el formulario en la pestaña activa (permiso `activeTab`: solo actúa cuando la persona pulsa).
 *  2. Guarda y entrega el perfil. La app, con la sesión de la persona, lo envía con «Conectar»; la extensión NUNCA lee la cuenta ni inicia sesión.
 * Seguridad (medida en la Fase 0): «conectar» solo se acepta desde un origen de la app; «leer» solo desde scripts de esta misma extensión;
 * y lo que se guarda pasa por `buildStored`, que descarta lo sensible y acota tamaños.
 */
import { buildStored, type Stored } from "../core/store"
import { APP_ORIGINS, STORE_KEY } from "./messages"

async function readStored(): Promise<Stored | null> {
  const r = await chrome.storage.local.get(STORE_KEY)
  return (r[STORE_KEY] as Stored | undefined) ?? null
}

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg.type === "get") {
    if (sender.id !== chrome.runtime.id) {
      send({ error: "no permitido" })
      return false
    }
    void readStored().then((stored) => send({ stored }))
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
