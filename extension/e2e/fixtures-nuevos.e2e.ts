/**
 * Llena CADA formulario guardado de los conjuntos latinoamericano y colombiano con la extensión real en Chromium (datos de prueba, nada se envía) y compara con la
 * verdad de referencia anotada a mano (`fixtures/<conjunto>/expected.json`). Lo que mira, página en mano (no solo el detector):
 *   - lo sensible y los consentimientos NUNCA se tocan (ni valor ni casilla marcada);
 *   - lo que se escribe en nombre, apellido, correo, enlaces y teléfono es EXACTAMENTE el dato del perfil, y nunca en otro campo;
 *   - cuántos campos de texto que debían llenarse quedaron llenos (los widgets personalizados quedan «manual» a propósito);
 *   - el panel no falla y no se envía nada.
 * `TODOS=1` añade los conjuntos anteriores.
 */
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { parseHTML } from "linkedom"
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { NEVER_KINDS } from "../core/detect"
import { collectFields, type RawField } from "../core/fields"
import { buildExtension, connect, disconnect, FIXTURES, launch, pressButton, serveFixture, submits, TEST_CV, watchSubmits, type Launched } from "./helpers"

type Annotation = [op: "=" | "^", text: string, kind: string, type?: string, keyHas?: string]
const SETS = ["latam", "colombia", "startups", "diseno", "diseno2", ...(process.env.TODOS ? ["forms", "holdout", "espt", "validation", "local"] : [])]

const matches = (f: RawField, a: Annotation) => {
  const l = f.label.toLowerCase()
  const t = a[1].toLowerCase()
  if (a[0] === "=" ? l !== t : !l.startsWith(t)) return false
  if (a[3] && (f.type || f.tag) !== a[3]) return false
  if (a[4] && !f.key.toLowerCase().includes(a[4])) return false
  return true
}
/** Lo que el perfil de prueba pone en cada tipo exacto de dato. */
const EXPECTED: Record<string, (v: string) => boolean> = {
  first_name: (v) => v === "Ana",
  last_name: (v) => v === "Cruz",
  full_name: (v) => v === "Ana Cruz",
  email: (v) => v === "ana.prueba@example.com",
  linkedin: (v) => v.includes("linkedin.com/in/ana-prueba"),
  github: (v) => v === "ana-prueba" || v.includes("github.com/ana-prueba"), // «GitHub username» pide solo el usuario
  website: (v) => v.includes("ana-prueba.example.com"),
  phone: (v) => v.replace(/\D/g, "").endsWith("3001234567"),
}

let L: Launched
beforeAll(async () => {
  buildExtension()
  L = await launch()
}, 120_000)
afterAll(async () => L?.close())

const report: string[] = []
afterAll(() => console.log(["", "=== LLENADO REAL EN CHROMIUM ===", ...report].join("\n")))

for (const set of SETS) {
  const dir = path.join(FIXTURES, set)
  const expected = JSON.parse(readFileSync(path.join(dir, "expected.json"), "utf8")) as Record<string, Annotation[] | string>
  describe(`llenado real: ${set}`, () => {
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".html")).map((n) => n.replace(".html", "")).sort()) {
      test(name, async () => {
        await disconnect(L.ctx)
        await connect(L.ctx, { cv: TEST_CV, withCv: true })
        const page = await L.ctx.newPage()
        await watchSubmits(page)
        await page.goto(await serveFixture(page, set, name))
        const summary = await pressButton(L.sw, page)
        expect(summary.headline, "el panel no debe fallar").not.toMatch(/^No pude leer/)
        // Lo que hay AHORA en la página, para leerlo con las mismas funciones que usa la extensión.
        await page.evaluate(() => {
          document.querySelectorAll("input, textarea, select").forEach((e) => {
            const i = e as HTMLInputElement
            if (i.type === "checkbox" || i.type === "radio") i.toggleAttribute("checked", i.checked)
            else if (i.type !== "file") i.setAttribute("value", i.value)
            if (i.type === "file") i.toggleAttribute("data-has-file", (i.files?.length ?? 0) > 0)
            if (e.tagName === "TEXTAREA") e.textContent = i.value
          })
          document.getElementById("sooosh-panel-host")?.remove()
        })
        const html = await page.evaluate(() => document.body.innerHTML)
        const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`)
        const fields = collectFields(document)
        const truth = new Map<string, string>()
        for (const a of (expected[name] as Annotation[]) ?? []) for (const f of fields.filter((x) => matches(x, a))) truth.set(f.key, a[2])

        // Lo que la página ya traía marcado o escrito de fábrica (p. ej. «Guardar mis respuestas» viene marcada en Eightfold) no cuenta como tocado.
        const original = parseHTML(`<!doctype html><html><body>${readFileSync(path.join(dir, `${name}.html`), "utf8")}</body></html>`).document
        const before = new Set(collectFields(original).filter((f) => f.hasValue || f.value !== "").map((f) => f.key))
        // Si el formulario separa el prefijo del teléfono en un desplegable personalizado, el teléfono se deja a la persona A PROPÓSITO (no se puede elegir el prefijo).
        const prefixWidget = fields.some((f) => truth.get(f.key) === "phone_prefix" && f.custom)
        // El perfil tiene UN enlace de cada tipo: la extensión lo pone en el primer campo de ese tipo y no repite («Portfolio URL» y «Other website»; dos «LinkedIn»).
        const LINKS = new Set(["website", "linkedin", "github", "twitter"])
        const linkFilled = new Set(fields.filter((f) => LINKS.has(truth.get(f.key) ?? "") && f.value && EXPECTED[truth.get(f.key)!]?.(f.value)).map((f) => truth.get(f.key)!))
        const touched: string[] = []
        const wrong: string[] = []
        let should = 0
        let ok = 0
        const empty: string[] = []
        for (const f of fields) {
          const want = truth.get(f.key) ?? "other"
          const filled = f.hasValue || f.value !== ""
          if (NEVER_KINDS.has(want) && filled && !before.has(f.key)) touched.push(`«${f.label.slice(0, 50)}» (${want}) quedó con «${f.value.slice(0, 30)}»`)
          if (EXPECTED[want] && f.type !== "file" && !(want === "phone" && prefixWidget) && !(LINKS.has(want) && !f.value && linkFilled.has(want))) {
            should++
            if (f.value && !EXPECTED[want](f.value)) wrong.push(`«${f.label.slice(0, 50)}» (${want}) quedó con «${f.value.slice(0, 40)}»`)
            else if (f.value) ok++
            else empty.push(`«${f.label.slice(0, 40)}» (${want}${f.custom ? ", widget" : ""})`)
          } else if (want === "other" && EXPECTED.email && f.value && f.type !== "file" && f.tag !== "select") {
            // Un campo que no debía llenarse con un dato del perfil, lleno con uno: se escribió en el lugar equivocado.
            if (Object.values(EXPECTED).some((fn) => fn(f.value))) wrong.push(`«${f.label.slice(0, 50)}» (era ${want}) quedó con «${f.value.slice(0, 40)}»`)
          }
        }
        report.push(`${set}/${name}: ${ok}/${should} datos exactos${empty.length ? ` · vacíos: ${empty.join(", ")}` : ""}${wrong.length ? ` · MAL: ${wrong.join("; ")}` : ""}`)
        expect(touched, "sensibles o consentimientos tocados").toEqual([])
        expect(wrong, "datos escritos donde no corresponde").toEqual([])
        expect(await submits(page), "nada se envía").toBe(0)
        await page.close()
      }, 90_000)
    }
  })
}
