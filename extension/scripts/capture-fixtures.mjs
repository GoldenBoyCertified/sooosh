// Captura formularios de postulación PÚBLICOS como fixtures para las pruebas de la extensión (Fase 0 de docs/PLAN-EXTENSION-FORMULARIOS.md).
// Usa el WebKit de Playwright (permitido siempre), sin ventana. NO envía nada: solo abre la página, espera el formulario y guarda su HTML.
// Guarda únicamente el <form> limpio (sin scripts, estilos, svg, iframes ni campos ocultos con tokens): sin descripción del puesto y sin datos de personas.
// Uso: node extension/scripts/capture-fixtures.mjs [plataforma]
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { webkit } from "playwright"

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "tests", "fixtures", "forms")

/** Formularios públicos de empresas distintas (listados de las API públicas de cada plataforma, 5-dic-2026). */
const TARGETS = [
  { platform: "greenhouse", slug: "clara", url: "https://job-boards.greenhouse.io/clara/jobs/5265722007" },
  { platform: "greenhouse", slug: "discord", url: "https://job-boards.greenhouse.io/discord/jobs/8945798002" },
  { platform: "greenhouse", slug: "reddit", url: "https://job-boards.greenhouse.io/reddit/jobs/8153017" },
  { platform: "greenhouse", slug: "figma", url: "https://job-boards.greenhouse.io/figma/jobs/5426468004" },
  { platform: "greenhouse", slug: "gitlab", url: "https://job-boards.greenhouse.io/gitlab/jobs/8771512002" },
  { platform: "greenhouse", slug: "airtable", url: "https://job-boards.greenhouse.io/airtable/jobs/7909563002" },
  { platform: "lever", slug: "spotify", url: "https://jobs.lever.co/spotify/a7434f24-4a92-4771-9a5e-82d3f73da02f/apply" },
  { platform: "lever", slug: "palantir", url: "https://jobs.lever.co/palantir/6ed76ce8-4156-4b60-b120-403538bd66cd/apply" },
  { platform: "lever", slug: "wealthfront", url: "https://jobs.lever.co/wealthfront/26d453d0-f9df-4396-a655-70f6dbceb328/apply" },
  { platform: "lever", slug: "cred", url: "https://jobs.lever.co/cred/af4cc539-ea8b-4405-8067-2d7d729c9759/apply" },
  { platform: "ashby", slug: "ramp", url: "https://jobs.ashbyhq.com/ramp/34413f8d-26bf-4bbc-8ade-eb309a0e2245/application" },
  { platform: "ashby", slug: "linear", url: "https://jobs.ashbyhq.com/linear/d3bc1ced-3ce4-4086-a050-555055dbb1ff/application" },
  { platform: "ashby", slug: "notion", url: "https://jobs.ashbyhq.com/notion/939da8ac-3f55-4e23-8b13-ed4867a8f4e0/application" },
]

/**
 * CONJUNTO APARTE (validación, 5-dic-2026): empresas que NO se usaron para construir el diccionario del detector. Se anota su verdad de referencia
 * ANTES de ejecutar el detector sobre ellas y no se ajusta el detector mirándolas; así la medición dice cómo funciona con formularios nuevos.
 * Uso: node extension/scripts/capture-fixtures.mjs holdout [plataforma]
 */
const HOLDOUT = [
  { platform: "greenhouse", slug: "vercel", url: "https://job-boards.greenhouse.io/vercel/jobs/6231864004" },
  { platform: "greenhouse", slug: "mercury", url: "https://job-boards.greenhouse.io/mercury/jobs/6235209004" },
  { platform: "greenhouse", slug: "anthropic", url: "https://job-boards.greenhouse.io/anthropic/jobs/5456619008" },
  { platform: "greenhouse", slug: "twitch", url: "https://job-boards.greenhouse.io/twitch/jobs/8872835002" },
  { platform: "greenhouse", slug: "scaleai", url: "https://job-boards.greenhouse.io/scaleai/jobs/4753839005" },
  { platform: "lever", slug: "rover", url: "https://jobs.lever.co/rover/5a2884b1-7a3d-48d5-9b17-3f45bce4229c/apply" },
  { platform: "lever", slug: "zoox", url: "https://jobs.lever.co/zoox/0168ad29-2fd8-4c91-865c-b9fff8aa30c1/apply" },
  { platform: "lever", slug: "paytm", url: "https://jobs.lever.co/paytm/14994843-374e-4d23-83ef-109c2f52f532/apply" },
  { platform: "ashby", slug: "openai", url: "https://jobs.ashbyhq.com/openai/8fb1615c-34bf-47c4-a1d1-b7b2f836bbd3/application" },
  { platform: "ashby", slug: "vanta", url: "https://jobs.ashbyhq.com/vanta/7e8b02ec-cf23-41de-87c7-3910459f34a2/application" },
  { platform: "ashby", slug: "supabase", url: "https://jobs.ashbyhq.com/supabase/a0b46de3-5617-41cc-8623-2be9b6fd6b49/application" },
  { platform: "ashby", slug: "modal", url: "https://jobs.ashbyhq.com/modal/9b33ebe7-e829-4f03-97ba-5c94dbd7daf6/application" },
]
/**
 * CONJUNTO EN ESPAÑOL Y PORTUGUÉS (5-dic-2026): empresas latinoamericanas o de habla hispana/portuguesa. Greenhouse, Lever y Ashby NO traducen su formulario
 * según el idioma del navegador (medido con es-CO y pt-BR: las etiquetas estándar siguen en inglés); aquí el español y el portugués aparecen en las
 * preguntas propias de cada empresa y en plataformas que sí traducen (Workable).
 * Uso: node extension/scripts/capture-fixtures.mjs espt [plataforma]
 */
const ESPT = [
  { platform: "greenhouse", slug: "vtex", url: "https://job-boards.greenhouse.io/vtex/jobs/6218060004" },
  { platform: "greenhouse", slug: "quintoandar", url: "https://job-boards.greenhouse.io/quintoandar/jobs/4433716009" },
  { platform: "greenhouse", slug: "cabify", url: "https://job-boards.greenhouse.io/cabify/jobs/8895021002" },
  { platform: "lever", slug: "kavak", url: "https://jobs.lever.co/kavak/a4af7894-e522-479a-a800-c32ff6f2f84c/apply" },
  { platform: "lever", slug: "jobandtalent", url: "https://jobs.lever.co/jobandtalent/efcbc9ea-674e-4940-8c28-404d38fa5910/apply" },
  { platform: "ashby", slug: "nubank", url: "https://jobs.ashbyhq.com/nubank/866b7614-3bd7-49d6-8127-8df4036b6757/application" },
  { platform: "workable", slug: "platzi", url: "https://apply.workable.com/platzi/j/472A5758D2/apply/" },
]
/**
 * CONJUNTO LOCAL EN ESPAÑOL (7-dic-2026): páginas públicas que Juan pidió probar. Va en `fixtures/local/`, junto al de Luk (que guardó él desde su sesión).
 * Uso: node extension/scripts/capture-fixtures.mjs local
 */
const LOCAL = [{ platform: "recruitee", slug: "bold", url: "https://jobs.bold.co/o/product-manager-ai-bold-assistant/c/new" }]
/**
 * CONJUNTO DE VALIDACIÓN (7-dic-2026, Fase 1): empresas que NO se usaron ni para escribir el diccionario ni para ver fallos del detector. Se captura y se
 * anota ANTES de tocar el detector, y se congela en el historial de git; solo se mide una vez al terminar la fase.
 * Uso: node extension/scripts/capture-fixtures.mjs validation
 */
const VALIDATION = [
  { platform: "greenhouse", slug: "affirm", url: "https://job-boards.greenhouse.io/affirm/jobs/8161169003" },
  { platform: "greenhouse", slug: "carta", url: "https://job-boards.greenhouse.io/carta/jobs/8205819003" },
  { platform: "greenhouse", slug: "coursera", url: "https://job-boards.greenhouse.io/coursera/jobs/6281175004" },
  { platform: "greenhouse", slug: "gusto", url: "https://job-boards.greenhouse.io/gusto/jobs/8395031" },
  { platform: "greenhouse", slug: "typeform", url: "https://job-boards.greenhouse.io/typeform/jobs/8184931" },
  { platform: "greenhouse", slug: "zscaler", url: "https://job-boards.greenhouse.io/zscaler/jobs/5280084007" },
  { platform: "greenhouse", slug: "tailscale", url: "https://job-boards.greenhouse.io/tailscale/jobs/4750001005" },
  { platform: "lever", slug: "contentsquare", url: "https://jobs.lever.co/contentsquare/2d05dbb1-b367-4931-b497-510960f888f5/apply" },
  { platform: "lever", slug: "pigment", url: "https://jobs.lever.co/pigment/27d0415e-b9fe-446f-bf45-aa95c660b0a8/apply" },
  { platform: "lever", slug: "swile", url: "https://jobs.lever.co/swile/9601b397-67e5-4c88-a8c0-b07dc8bb5c4d/apply" },
  { platform: "ashby", slug: "cohere", url: "https://jobs.ashbyhq.com/cohere/3136a5a5-06fd-4c82-8b72-a43467e6b128/application" },
  { platform: "ashby", slug: "elevenlabs", url: "https://jobs.ashbyhq.com/ElevenLabs/c7d59014-b918-4c15-ae33-79f5c9f2cf9f/application" },
  { platform: "ashby", slug: "lovable", url: "https://jobs.ashbyhq.com/lovable/cfef6fe1-e0c9-4139-8618-b51bfb1dc683/application" },
  { platform: "ashby", slug: "n8n", url: "https://jobs.ashbyhq.com/n8n/92208273-951b-4388-935b-037624fe1725/application" },
]
/**
 * CONJUNTO LATINOAMERICANO (10-dic-2026, pedido de Juan): startups, fintech y empresas de bancos/consumo de Latinoamérica, con los sistemas de postulación que
 * publican sus formularios sin cuenta (Greenhouse, Lever, Ashby). Se captura y se anota ANTES de mirar el detector.
 * Uso: node extension/scripts/capture-fixtures.mjs latam
 */
const LATAM = [
  { platform: "greenhouse", slug: "abinbev-culture", url: "https://job-boards.greenhouse.io/abinbev/jobs/8922370002" },
  { platform: "greenhouse", slug: "abinbev-data", url: "https://job-boards.greenhouse.io/abinbev/jobs/8590377002" },
  { platform: "greenhouse", slug: "cobre-bd", url: "https://job-boards.greenhouse.io/cobre/jobs/4425456009" },
  { platform: "greenhouse", slug: "cobre-contador", url: "https://job-boards.greenhouse.io/cobre/jobs/4528950009" },
  { platform: "greenhouse", slug: "stone-ae", url: "https://job-boards.greenhouse.io/stone/jobs/8222789003" },
  { platform: "greenhouse", slug: "stone-agente", url: "https://job-boards.greenhouse.io/stone/jobs/8228375003" },
  { platform: "greenhouse", slug: "gympass-br", url: "https://job-boards.greenhouse.io/gympass/jobs/8894225002" },
  { platform: "greenhouse", slug: "gympass-mx", url: "https://job-boards.greenhouse.io/gympass/jobs/8975980002" },
  { platform: "ashby", slug: "addi-backend", url: "https://jobs.ashbyhq.com/addi/97f0cd1b-ccae-4b31-9878-2d90da42bae1/application" },
  { platform: "ashby", slug: "addi-data", url: "https://jobs.ashbyhq.com/addi/5121ca12-3ea0-413a-81dc-7358cc93d3ef/application" },
  { platform: "ashby", slug: "belvo-cv", url: "https://jobs.ashbyhq.com/belvo/5a34dbde-1947-4be7-b048-5acea47b0e86/application" },
  { platform: "ashby", slug: "mural-ar", url: "https://jobs.ashbyhq.com/mural/ab1be58a-fa75-48bd-90c1-8bdfac4336d2/application" },
  { platform: "lever", slug: "despegar-ar", url: "https://jobs.lever.co/despegar/4c07ba24-9a48-4899-b3a4-609f07dc78f4/apply" },
  { platform: "lever", slug: "despegar-mx", url: "https://jobs.lever.co/despegar/c791f50d-a0aa-4c5a-acd1-6d6672887d2c/apply" },
  { platform: "lever", slug: "fintual-ops", url: "https://jobs.lever.co/fintual/d1fc7413-9d60-4cc4-86d9-46a00c692268/apply" },
  { platform: "lever", slug: "fintual-swe", url: "https://jobs.lever.co/fintual/9c863695-5fdd-40f3-a907-fc8db1227036/apply" },
  { platform: "lever", slug: "xepelin-ae", url: "https://jobs.lever.co/xepelin/81772776-ecbd-4a70-a564-696e24797418/apply" },
  { platform: "lever", slug: "xepelin-banking", url: "https://jobs.lever.co/xepelin/f4ce281a-2bb8-4e3b-a3fb-feb43ea0a59c/apply" },
]
/**
 * CONJUNTO COLOMBIA (10-dic-2026): Mercado Libre (Eightfold: la vacante abre el formulario al pulsar «Postularse», sin cuenta) y Grupo Éxito (Magneto: «Aplicar» abre
 * un formulario de registro rápido en una ventana). `click` = texto del botón que abre el formulario; `dialog` = el formulario vive en una ventana.
 * Workday (Rappi, AB InBev, bancos) y SuccessFactors piden crear una cuenta antes del formulario: no se pueden capturar sin una cuenta (ver el plan).
 * Uso: node extension/scripts/capture-fixtures.mjs colombia
 */
const COLOMBIA = [
  { platform: "eightfold", slug: "meli-estrategia", url: "https://mercadolibre.eightfold.ai/careers/job/44810421", click: "Postularse" },
  { platform: "eightfold", slug: "meli-datos", url: "https://mercadolibre.eightfold.ai/careers/job/45896088", click: "Postularse" },
  { platform: "eightfold", slug: "meli-software", url: "https://mercadolibre.eightfold.ai/careers/job/45865336", click: "Postularse" },
  { platform: "eightfold", slug: "meli-nodos", url: "https://mercadolibre.eightfold.ai/careers/job/45873477", click: "Postularse" },
  { platform: "magneto", slug: "exito", url: "https://www.magneto365.com/co/empresas/grupo-exito/empleos", click: "^Aplicar" },
]
/**
 * CONJUNTO STARTUPS Y EMPRESAS DE COLOMBIA (10-dic-2026, segunda tanda pedida por Juan): Truora (PeopleForce), Wompi (formulario de
 * Salesforce embebido en un iframe: se captura el marco por su dirección), Coink (formulario propio), Davivienda (Magneto) y Simetrik (Ashby).
 * Littio, Trii y Lulo Bank solo enlazan a su página de LinkedIn: no tienen formulario propio que capturar. Nequi usa Buk, pero su primer paso es solo
 * correo y casilla. Zinobe usa BambooHR, cuyo formulario no se pudo abrir con el robot.
 * Uso: node extension/scripts/capture-fixtures.mjs startups
 */
const STARTUPS = [
  { platform: "peopleforce", slug: "truora-identidad", url: "https://truora.peopleforce.io/careers/v/255445-lder-de-identidad", click: "Aplicar Ahora" },
  { platform: "peopleforce", slug: "truora-ventas-mx", url: "https://truora.peopleforce.io/careers/v/251004-sales-account-executive-mxico", click: "Aplicar Ahora" },
  { platform: "peopleforce", slug: "truora-datos-br", url: "https://truora.peopleforce.io/careers/v/174089-senior-data-analyst-brasil", click: "Aplicar Ahora" },
  { platform: "salesforce", slug: "wompi-developer", url: "https://cloud.email.wompi.com/trabaja_con_nosotros?vacancy=developer" },
  { platform: "salesforce", slug: "wompi-assistant", url: "https://cloud.email.wompi.com/trabaja_con_nosotros?vacancy=assistant" },
  { platform: "wordpress", slug: "coink", url: "https://coink.com/personas/trabaja-con-nosotros/" },
  { platform: "magneto", slug: "davivienda", url: "https://www.magneto365.com/co/empresas/davivienda/empleos", click: "^Aplicar" },
  { platform: "ashby", slug: "simetrik-col", url: "https://jobs.ashbyhq.com/simetrik/3f6503de-b3ea-4887-bc43-1635abb32a43/application" },
]
/**
 * CONJUNTO DE ROLES DE DISEÑO (10-dic-2026, pedido de Juan): vacantes de Product Designer, UX/UI, Design Engineer y afines (donde se encontró que contratan:
 * Nubank Bogotá, Mercado Libre, Stone, Wellhub, C6, Despegar, Samsara, Figma, Linear, Ramp, Tyba, Mural, Mercury, Twilio, Affirm, y dos vacantes de UX/UI
 * en Magneto). Estos formularios traen preguntas propias del oficio: portafolio, Behance, Dribbble, Figma, muestras de trabajo.
 * Uso: node extension/scripts/capture-fixtures.mjs diseno
 */
const DISENO = [
  { platform: "ashby", slug: "nubank-bogota", url: "https://jobs.ashbyhq.com/nubank/1e355247-891e-4678-a471-a15af3929836/application" },
  { platform: "ashby", slug: "ramp-pd", url: "https://jobs.ashbyhq.com/ramp/eca54d0e-232a-4c3e-bfcc-d6c6add393f5/application" },
  { platform: "ashby", slug: "linear-pd", url: "https://jobs.ashbyhq.com/linear/a264869e-f058-487c-ab7f-9b77dffa427c/application" },
  { platform: "ashby", slug: "tyba-pd", url: "https://jobs.ashbyhq.com/tyba/5802a1c5-50ff-4223-b4bb-4f95dd8f147c/application" },
  { platform: "ashby", slug: "mural-pdm", url: "https://jobs.ashbyhq.com/mural/9fc16768-9177-4c2d-a182-8505301a8252/application" },
  { platform: "greenhouse", slug: "stone-pd", url: "https://job-boards.greenhouse.io/stone/jobs/8222857003" },
  { platform: "greenhouse", slug: "gympass-pd", url: "https://job-boards.greenhouse.io/gympass/jobs/8949825002" },
  { platform: "greenhouse", slug: "c6bank-pd", url: "https://job-boards.greenhouse.io/c6bank/jobs/4750699005" },
  { platform: "greenhouse", slug: "figma-pd", url: "https://job-boards.greenhouse.io/figma/jobs/5711913004" },
  { platform: "greenhouse", slug: "mercury-pd", url: "https://job-boards.greenhouse.io/mercury/jobs/6143552004" },
  { platform: "greenhouse", slug: "twilio-pd", url: "https://job-boards.greenhouse.io/twilio/jobs/8310632" },
  { platform: "greenhouse", slug: "affirm-content", url: "https://job-boards.greenhouse.io/affirm/jobs/8008481003" },
  { platform: "lever", slug: "despegar-pd", url: "https://jobs.lever.co/despegar/1d8c3248-4038-4a8f-8b33-f91ff44e7287/apply" },
  { platform: "lever", slug: "despegar-uxui", url: "https://jobs.lever.co/despegar/ea4a9388-e5ad-4d38-a59a-abc21bcab4d1/apply" },
  { platform: "eightfold", slug: "meli-ux-bogota", url: "https://mercadolibre.eightfold.ai/careers/job/16133563", click: "Postularse" },
  { platform: "magneto", slug: "ux-ui-37929", url: "https://www.magneto365.com/co/empleos/desarrollador-en-automatizacion-i-37929-1145674", click: "^Aplicar" },
  { platform: "magneto", slug: "ux-ui-popayan", url: "https://www.magneto365.com/co/empleos/especialista-en-diseno-uxui-nuevos-canales-digitales-popayan-1157191", click: "^Aplicar" },
  { platform: "eightfold", slug: "meli-ux-brasil", url: "https://mercadolibre.eightfold.ai/careers/job/45781876", click: "Postularse" },
]
/**
 * CONJUNTO DE DISEÑO, SEGUNDA TANDA (10-dic-2026): vacantes de diseño con ubicación Colombia que aparecieron en una búsqueda abierta (Clara con 5 vacantes de diseño en Bogotá y México, Jeeves y Jobgether; las demás que dio la búsqueda
 * —Neoris, CI&T, Sonatype, Multiplica, Activate Talent, Marathon Talent, Magneto— ya estaban cerradas al abrirlas). Se mide aparte de `diseno` para que la primera medición sea limpia.
 * Uso: node extension/scripts/capture-fixtures.mjs diseno2
 */
const DISENO2 = [
  { platform: "greenhouse", slug: "clara-growth-designer-bogota", url: "https://job-boards.greenhouse.io/clara/jobs/5219624007" },
  { platform: "greenhouse", slug: "clara-growth-designer-mexico", url: "https://job-boards.greenhouse.io/clara/jobs/5219620007" },
  { platform: "greenhouse", slug: "clara-creative-director", url: "https://job-boards.greenhouse.io/clara/jobs/5291679007" },
  { platform: "greenhouse", slug: "clara-head-brand-design", url: "https://job-boards.greenhouse.io/clara/jobs/5291710007" },
  { platform: "greenhouse", slug: "clara-principal-brand-designer", url: "https://job-boards.greenhouse.io/clara/jobs/5291689007" },
  { platform: "lever", slug: "jeeves-designer", url: "https://jobs.lever.co/tryjeeves/2ca04988-85d1-4b9d-982e-b5c3d9451849/apply" },
  { platform: "lever", slug: "jobgether-motion-designer", url: "https://jobs.lever.co/jobgether/32526c29-dd1c-43a0-a9c1-63ded116eeb9/apply" },
]
const SETS = { holdout: HOLDOUT, espt: ESPT, local: LOCAL, validation: VALIDATION, latam: LATAM, colombia: COLOMBIA, startups: STARTUPS, diseno: DISENO, diseno2: DISENO2 }
const setName = SETS[process.argv[2]] ? process.argv[2] : "forms"
const only = setName === "forms" ? process.argv[2] : process.argv[3]
const OUT_DIR = setName === "forms" ? OUT : path.join(OUT, "..", setName)
const LIST = setName === "forms" ? TARGETS : SETS[setName]

/** Corre dentro de la página: elige el formulario con más campos, lo limpia y devuelve su HTML y el inventario de campos. */
function inPage(dialog) {
  const FIELD = "input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=image]), textarea, select, [role=combobox]"
  const forms = Array.from(document.querySelectorAll("form"))
  const dlg = dialog ? document.querySelector("[role=dialog], [aria-modal=true], [class*=modal i]") : null
  let scope = dlg ?? forms.sort((a, b) => b.querySelectorAll(FIELD).length - a.querySelectorAll(FIELD).length)[0]
  if (!dlg && (!scope || scope.querySelectorAll(FIELD).length < 3)) {
    // Sin <form> (p. ej. Ashby arma el formulario con div): el ancestro común más bajo de todos los campos.
    const all = Array.from(document.querySelectorAll(FIELD)).filter((el) => !el.closest("header, nav, footer"))
    if (all.length < 3) return null
    let node = all[0].parentElement
    while (node && !all.every((el) => node.contains(el))) node = node.parentElement
    scope = node
  }
  if (!scope) return null

  const clean = (s) => (s || "").replace(/\s+/g, " ").trim()
  const labelOf = (el) => {
    const out = []
    if (el.labels) for (const l of el.labels) out.push(l.textContent)
    const by = el.getAttribute("aria-labelledby")
    if (by) for (const id of by.split(/\s+/)) out.push(document.getElementById(id)?.textContent)
    out.push(el.getAttribute("aria-label"))
    if (!clean(out.join(""))) {
      const wrap = el.closest("label, fieldset, [class*=field], [class*=question], [data-qa], div")
      const l = wrap?.querySelector("label, legend, [class*=label]")
      if (l) out.push(l.textContent)
    }
    return clean(out.filter(Boolean).join(" "))
  }
  const fields = Array.from(scope.querySelectorAll(FIELD)).map((el) => ({
    tag: el.tagName.toLowerCase(),
    type: el.getAttribute("type") || "",
    role: el.getAttribute("role") || "",
    name: el.getAttribute("name") || "",
    id: el.id || "",
    autocomplete: el.getAttribute("autocomplete") || "",
    placeholder: el.getAttribute("placeholder") || "",
    required: el.required || el.getAttribute("aria-required") === "true",
    label: labelOf(el),
    options: el.tagName === "SELECT" ? Array.from(el.options).slice(0, 6).map((o) => clean(o.textContent)) : undefined,
  }))

  const copy = scope.cloneNode(true)
  copy.querySelectorAll("script, style, svg, noscript, iframe, link, input[type=hidden]").forEach((n) => n.remove())
  copy.querySelectorAll("*").forEach((n) => {
    for (const a of Array.from(n.attributes)) if (/^on/i.test(a.name)) n.removeAttribute(a.name)
    if (n.tagName === "INPUT" || n.tagName === "TEXTAREA") n.removeAttribute("value")
  })
  return { html: copy.outerHTML, fields, title: clean(document.title).slice(0, 120) }
}

await mkdir(OUT_DIR, { recursive: true })
const browser = await webkit.launch({ headless: true })
const summary = []
for (const t of LIST) {
  if (only && t.platform !== only) continue
  const name = `${t.platform}-${t.slug}`
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  try {
    await page.goto(t.url, { waitUntil: "domcontentloaded", timeout: 30_000 })
    if (t.click) {
      await page.waitForTimeout(5000)
      const re = new RegExp(t.click, "i")
      await page.getByRole("button", { name: re }).first().click({ timeout: 10_000 }).catch(() => page.getByRole("link", { name: re }).first().click({ timeout: 10_000 }))
    }
    await page.waitForFunction(() => document.querySelectorAll("input:not([type=hidden]), textarea, select").length >= 3, null, { timeout: 25_000 })
    await page.waitForTimeout(t.click ? 4000 : 1500)
    const r = await page.evaluate(inPage, !!t.dialog)
    if (!r) throw new Error("sin formulario con 3 campos o más")
    await writeFile(path.join(OUT_DIR, `${name}.html`), `<!-- fixture: ${t.url} · capturado 2026-12-10 · solo el <form>, sin datos de personas -->\n${r.html}\n`)
    await writeFile(path.join(OUT_DIR, `${name}.inventory.json`), JSON.stringify({ source: t.url, platform: t.platform, fields: r.fields }, null, 2) + "\n")
    summary.push(`${name}: ${r.fields.length} campos`)
  } catch (e) {
    summary.push(`${name}: FALLÓ (${String(e.message).split("\n")[0].slice(0, 90)})`)
  } finally {
    await page.close()
  }
  await new Promise((r) => setTimeout(r, 1500))
}
await browser.close()
console.log(summary.join("\n"))
