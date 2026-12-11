/**
 * Ayudantes de las pruebas con Chromium real (excepción de CLAUDE.md, 5-dic-2026: Chromium de Playwright, perfil temporal, como script; nunca por el MCP).
 * Cargan la versión de pruebas de la extensión, sirven las fixtures como páginas locales y entregan el perfil como lo haría la app («Conectar»).
 * Nada se envía: toda petición que no sea GET se aborta.
 */
import { execFileSync } from "node:child_process"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { chromium, type BrowserContext, type Page, type Worker } from "playwright"
import type { CV } from "../../lib/schemas/cv"
import { buildValues } from "../core/profile"

const ext = path.join(import.meta.dirname, "..")
export const DIST = path.join(ext, "dist-test") // la versión de pruebas; nunca se usa ni se toca `extension/dist` (la que carga Chrome)
export const FIXTURES = path.join(ext, "tests", "fixtures")
export const FAKE_APP = "http://localhost:3000"

export function buildExtension() {
  execFileSync("node", [path.join(ext, "scripts", "build.mjs"), "--test"], { cwd: path.join(ext, ".."), stdio: ["ignore", "ignore", "inherit"] })
}

/** El CV de prueba: datos inventados, nada de ninguna persona. */
export const TEST_CV = {
  header: {
    fullName: "Ana Cruz",
    email: "ana.prueba@example.com",
    phone: "+57 300 123 4567",
    location: "Bogotá, Colombia",
    taglines: [],
    links: [
      { label: "LinkedIn", url: "https://linkedin.com/in/ana-prueba" },
      { label: "GitHub", url: "https://github.com/ana-prueba" },
      { label: "Portafolio", url: "https://ana-prueba.example.com" },
    ],
  },
  experience: [{ company: "Empresa de Prueba", role: "Diseñadora de producto", startDate: "2022", endDate: "Actual", bullets: [] }],
  education: [],
  skills: [],
} as unknown as CV

/** Un PDF mínimo y falso, en base64: solo para comprobar que se adjunta. */
export const TEST_PDF_B64 = Buffer.from("%PDF-1.4\n% archivo de prueba, sin datos de nadie\n%%EOF\n").toString("base64")

export type Launched = { ctx: BrowserContext; sw: Worker; close: () => Promise<void>; blocked: string[]; reads: string[] }

/** ¿Es una consulta de LECTURA (GraphQL `query`, sin `mutation`)? Ashby carga sus ofertas y su formulario con POST de lectura; una mutación o una subida nunca pasa. */
export const isReadQuery = (body: string) => /"query"\s*:\s*"\s*query\b/.test(body) && !/mutation/i.test(body)

export async function launch(): Promise<Launched> {
  const profile = await mkdtemp(path.join(os.tmpdir(), "sooosh-e2e-"))
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
  })
  // Nada se envía: todo lo que no sea lectura se aborta (la telemetría de las páginas incluida). Solo pasan las consultas GraphQL de lectura.
  const blocked: string[] = []
  const reads: string[] = []
  await ctx.route("**/*", (route) => {
    const req = route.request()
    const m = req.method()
    if (m === "GET" || m === "HEAD" || m === "OPTIONS") return route.fallback()
    if (isReadQuery(req.postData() ?? "")) {
      reads.push(`${m} ${new URL(req.url()).host}`)
      return route.fallback()
    }
    blocked.push(`${m} ${new URL(req.url()).host}`)
    return route.abort()
  })
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker", { timeout: 20_000 }))
  return {
    ctx,
    sw,
    blocked,
    reads,
    close: async () => {
      await ctx.close().catch(() => undefined)
      await rm(profile, { recursive: true, force: true })
    },
  }
}

/** Sirve una fixture como página local en https://fixtures.test/<nombre>. */
export async function serveFixture(page: Page, dir: string, name: string): Promise<string> {
  const html = await readFile(path.join(FIXTURES, dir, `${name}.html`), "utf8")
  const url = `https://fixtures.test/${name}`
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><html><head><meta charset="utf-8"><title>${name}</title></head><body>${html}</body></html>` }))
  return url
}

export async function servePage(page: Page, name: string, bodyHtml: string): Promise<string> {
  const url = `https://fixtures.test/${name}`
  await page.route(url, (route) => route.fulfill({ contentType: "text/html", body: `<!doctype html><html><head><meta charset="utf-8"></head><body>${bodyHtml}</body></html>` }))
  return url
}

/** Entrega el perfil a la extensión como lo haría la app al pulsar «Conectar». */
export async function connect(ctx: BrowserContext, opts: { cv?: CV; withCv?: boolean; prefs?: { showSend?: boolean; autoAccept?: boolean; englishLevel?: string; github?: string }; salary?: object } = {}): Promise<Record<string, unknown>> {
  const app = await ctx.newPage()
  await app.route(`${FAKE_APP}/**`, (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>app falsa</title><body>app</body>" }))
  await app.goto(`${FAKE_APP}/`)
  const values = buildValues(opts.cv ?? TEST_CV, { hasCv: opts.withCv })
  const message = {
    source: "sooosh-app",
    type: "connect",
    values,
    cv: opts.withCv ? { name: "cv-prueba.pdf", mime: "application/pdf", base64: TEST_PDF_B64 } : undefined,
    prefs: opts.prefs,
    salary: opts.salary,
  }
  const reply = await app.evaluate(
    (m) =>
      new Promise<Record<string, unknown>>((resolve) => {
        const on = (e: MessageEvent) => {
          if (e.source === window && e.data?.source === "sooosh-ext") {
            window.removeEventListener("message", on)
            resolve(e.data)
          }
        }
        window.addEventListener("message", on)
        window.postMessage(m, location.origin)
        setTimeout(() => resolve({ timeout: true }), 8000)
      }),
    message,
  )
  await app.close()
  return reply
}

/** Dispara lo mismo que el botón de la extensión sobre la pestaña indicada y espera el resumen. */
export async function pressButton(sw: Worker, page: Page): Promise<{ headline: string; lines: string[] }> {
  const url = page.url()
  await sw.evaluate(async (u) => {
    const tabs = await (globalThis as unknown as { chrome: { tabs: { query(q: object): Promise<{ id: number; url: string }[]> } } }).chrome.tabs.query({})
    const tab = tabs.find((t) => t.url === u)
    if (!tab) throw new Error("no encontré la pestaña " + u)
    await (globalThis as unknown as { __sooosh_run(id: number): Promise<void> }).__sooosh_run(tab.id)
  }, url)
  await page.waitForFunction(
    () => {
      const h = document.getElementById("sooosh-panel-host")?.shadowRoot?.querySelector(".h")?.textContent ?? ""
      return h !== "" && !/^(Leyendo|Llenando|Verificando)/.test(h)
    },
    null,
    { timeout: 60_000 },
  )
  return panelText(page)
}

export const panelText = (page: Page) =>
  page.evaluate(() => {
    const root = document.getElementById("sooosh-panel-host")?.shadowRoot
    return { headline: root?.querySelector(".h")?.textContent ?? "", lines: Array.from(root?.querySelectorAll(".l") ?? []).map((p) => p.textContent ?? "") }
  })

export const valueOf = (page: Page, selector: string) => page.evaluate((s) => (document.querySelector(s) as HTMLInputElement | null)?.value ?? null, selector)

/** Desconecta el perfil, como lo haría la app con «Desconectar y borrar». */
export async function disconnect(ctx: BrowserContext): Promise<void> {
  const app = await ctx.newPage()
  await app.route(`${FAKE_APP}/**`, (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>app falsa</title><body>app</body>" }))
  await app.goto(`${FAKE_APP}/`)
  await app.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener("message", (e) => e.data?.source === "sooosh-ext" && resolve())
        window.postMessage({ source: "sooosh-app", type: "disconnect" }, location.origin)
        setTimeout(resolve, 5000)
      }),
  )
  await app.close()
}

/** Cuenta los envíos de formulario que intente la página (debe ser 0: la extensión nunca envía). */
export async function watchSubmits(page: Page): Promise<void> {
  await page.addInitScript(() => {
    ;(window as unknown as { __submits: number }).__submits = 0
    document.addEventListener("submit", () => (window as unknown as { __submits: number }).__submits++, true)
  })
}
export const submits = (page: Page) => page.evaluate(() => (window as unknown as { __submits?: number }).__submits ?? 0)
export const checkedCount = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll<HTMLInputElement>("input[type=checkbox], input[type=radio]")).filter((i) => i.checked).length)
export const panels = (page: Page) => page.evaluate(() => document.querySelectorAll("#sooosh-panel-host").length)

/** Manda un mensaje de la app a la extensión (como lo haría Ajustes) y devuelve su respuesta. */
export async function askApp(ctx: BrowserContext, message: object): Promise<Record<string, unknown>> {
  const app = await ctx.newPage()
  await app.route(`${FAKE_APP}/**`, (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>app falsa</title><body>app</body>" }))
  await app.goto(`${FAKE_APP}/`)
  const reply = await app.evaluate(
    (m) =>
      new Promise<Record<string, unknown>>((resolve) => {
        const on = (e: MessageEvent) => {
          if (e.source === window && e.data?.source === "sooosh-ext") {
            window.removeEventListener("message", on)
            resolve(e.data)
          }
        }
        window.addEventListener("message", on)
        window.postMessage({ source: "sooosh-app", ...m }, location.origin)
        setTimeout(() => resolve({ timeout: true }), 8000)
      }),
    message,
  )
  await app.close()
  return reply
}
