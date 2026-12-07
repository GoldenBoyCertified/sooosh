/**
 * Lo que corre en la página de la empresa cuando la persona pulsa el botón de la extensión (etapa 1 del plan):
 * espera a que la página se calme → encuentra el formulario → decide qué hacer con cada campo → llena → VERIFICA → muestra un resumen.
 * Reglas medidas en las Fases 0 y 1 (docs/INFORME-FASE-0-EXTENSION.md y docs/PLAN-EXTENSION-FORMULARIOS.md):
 *  - Llenar antes de que la página termine de cargarse se pierde: se espera a que el DOM esté quieto, se lee de vuelta tras un momento y se reintenta una vez.
 *  - Nunca se pisa lo que la página ya tiene, ni lo bloqueado; lo sensible y los consentimientos no se tocan; los widgets personalizados se dejan a la persona.
 *  - NUNCA se envía el formulario: aquí no hay ningún clic en «enviar» ni `submit()`; una prueba lo vigila.
 */
import { detectAll } from "../core/detect"
import { collectFields, type RawField } from "../core/fields"
import { applyPlanned, readBack, sameValue } from "../core/fill"
import { planFill, type PlannedField } from "../core/plan"
import { pickRoot } from "../core/scope"
import type { Stored, StoredCv } from "../core/store"
import { buildSummary, type Outcome } from "../core/summary"
import { showPanel } from "../panel/toast"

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

const entry = (f: RawField, p: PlannedField) => ({ key: p.key, label: f.label, kind: p.kind, required: p.required })

async function main(): Promise<void> {
  const res = (await chrome.runtime.sendMessage({ type: "get" })) as { stored?: Stored | null } | undefined
  const stored = res?.stored
  if (!stored) {
    showPanel({ headline: "Aún no hay un perfil conectado.", lines: ["Abre Sooosh y pulsa «Conectar» para que pueda llenar formularios."] })
    return
  }
  showPanel({ headline: "Leyendo el formulario…", lines: [] })
  await settle()

  const fields = collectFields(pickRoot(document))
  const plan = planFill(fields, stored.values, detectAll(fields))
  const file = stored.cv ? toFile(stored.cv) : undefined

  const outcomes: Outcome[] = []
  const written: { field: RawField; plan: PlannedField; outcome: Outcome }[] = []
  plan.forEach((p, i) => {
    const f = fields[i]
    if (p.state !== "seguro" && p.state !== "revisa") {
      outcomes.push({ ...entry(f, p), state: p.state, reason: p.reason })
      return
    }
    const r = applyPlanned(f, p, { file })
    const outcome: Outcome = r.ok ? { ...entry(f, p), state: p.state === "revisa" ? "lleno_revisa" : "lleno" } : { ...entry(f, p), state: "no_pude", reason: r.reason }
    outcomes.push(outcome)
    if (r.ok) written.push({ field: f, plan: p, outcome })
  })

  // Verificación: la página puede haber restablecido lo escrito. Se lee de vuelta, se reintenta UNA vez y lo que siga perdido se dice.
  await sleep(1500)
  const lost = (w: (typeof written)[number]) => {
    const el = w.field.controls[0]
    if (!el || !el.isConnected) return true
    if (w.field.type === "file") return ((el as HTMLInputElement).files?.length ?? 0) === 0
    return !sameValue(w.plan.kind, w.plan.value ?? "", readBack(el))
  }
  const retry = written.filter(lost)
  for (const w of retry) applyPlanned(w.field, w.plan, { file })
  if (retry.length) await sleep(1000)
  for (const w of retry) {
    if (lost(w)) {
      w.outcome.state = "no_pude"
      w.outcome.reason = "La página borró lo que escribí."
    }
  }

  showPanel(buildSummary(outcomes))
}

const w = window as unknown as { __sooosh_running?: boolean }
if (!w.__sooosh_running) {
  w.__sooosh_running = true
  main()
    .catch((e) => showPanel({ headline: "No pude leer este formulario.", lines: [String(e instanceof Error ? e.message : e).slice(0, 160)] }))
    .finally(() => {
      w.__sooosh_running = false
    })
}
