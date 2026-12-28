// Siembra el directorio de empresas (company_candidates) con empresas grandes de LATAM y España cuyo tablero no podemos leer: halla su página de empleo y la guarda.
// node --env-file=.env.local scripts/discovery/seed-directory.mjs [--dry]
import postgres from "postgres"

const UA = "SoooshBot/0.1 (buscador de ofertas)"
const DRY = process.argv.includes("--dry")
// nombre | dominio | país
const LIST = `
Bancolombia|bancolombia.com|CO
Davivienda|davivienda.com|CO
Banco de Bogotá|bancodebogota.com|CO
Banco de Occidente|bancodeoccidente.com.co|CO
Banco AV Villas|avvillas.com.co|CO
Banco Popular|bancopopular.com.co|CO
Banco Falabella|bancofalabella.com.co|CO
Davibank (antes Scotiabank Colpatria)|davibank.com|CO
Itaú Colombia|itau.co|CO
BBVA Colombia|bbva.com.co|CO
Bancamía|bancamia.com.co|CO
Bancoomeva|bancoomeva.com.co|CO
Banco Caja Social|bancocajasocial.com|CO
Banco Agrario|bancoagrario.gov.co|CO
Banco GNB Sudameris|gnbsudameris.com.co|CO
Banco Pichincha Colombia|bancopichincha.com.co|CO
Banco W|bancow.com.co|CO
Bancolombia Nequi|nequi.com.co|CO
Daviplata|daviplata.com|CO
Lulo Bank|lulobank.com|CO
RappiPay|rappipay.co|CO
Mercado Libre|careers-meli.mercadolibre.com|LATAM
Mercado Pago|mercadopago.com|LATAM
Rappi|rappi.com|LATAM
Addi|addi.com|CO
Bold|bold.co|CO
Wompi|wompi.com|CO
Treinta|treinta.co|CO
Truora|truora.com|CO
Kushki|kushki.com|LATAM
Platzi|platzi.com|LATAM
Siigo|siigo.com|CO
Alegra|alegra.com|CO
Habi|habi.co|CO
Tul|tul.co|CO
Frubana|frubana.com|LATAM
Merqueo|merqueo.com|CO
Simetrik|simetrik.com|LATAM
Cobre|cobre.co|CO
Zemoga|zemoga.com|CO
Globant|globant.com|LATAM
Endava|endava.com|LATAM
EPAM|epam.com|LATAM
Perficient Latinoamérica|perficient.com|LATAM
Grupo Éxito|grupoexito.com.co|CO
Cencosud|cencosud.com|LATAM
Falabella|falabella.com|LATAM
Alkosto|alkosto.com|CO
Grupo Nutresa|gruponutresa.com|CO
Grupo Argos|grupoargos.com|CO
Cemex|cemex.com|MX
EPM|epm.com.co|CO
Ecopetrol|ecopetrol.com.co|CO
Avianca|avianca.com|CO
LATAM Airlines|latamairlines.com|LATAM
Copa Airlines|copaair.com|PA
Claro Colombia|claro.com.co|CO
Movistar Colombia|movistar.com.co|CO
Tigo Colombia|tigo.com.co|CO
ETB|etb.com|CO
Celsia|celsia.com|CO
Grupo Sura|gruposura.com|CO
Protección|proteccion.com|CO
Sanitas|colsanitas.com|CO
Seguros Bolívar|segurosbolivar.com|CO
Mapfre|mapfre.com|ES
Allianz|allianz.com.co|CO
Softtek|softtek.com|LATAM
Accenture|accenture.com|LATAM
Deloitte|deloitte.com|LATAM
KPMG|kpmg.com|LATAM
PwC|pwc.com|LATAM
EY|ey.com|LATAM
Thoughtworks|thoughtworks.com|LATAM
Pragma|pragma.com.co|CO
Sophos Solutions|sophossolutions.com|CO
Grupo Aval|grupoaval.com|CO
Clip|clip.mx|MX
Kavak|kavak.com|LATAM
Bitso|bitso.com|MX
Konfío|konfio.mx|MX
Clara|clara.com|MX
Kueski|kueski.com|MX
Stori|storicard.com|MX
Nubank|nu.com.mx|MX
Albo|albo.mx|MX
Cabify|cabify.com|ES
DiDi México|didiglobal.com|MX
Betterfly|betterfly.com|LATAM
Belvo|belvo.com|LATAM
Aplazo|aplazo.mx|MX
Creditas|creditas.com|LATAM
Ualá|uala.com.ar|AR
Naranja X|naranjax.com|AR
Despegar|despegar.com|AR
Tiendanube|tiendanube.com|AR
Mural|mural.co|LATAM
Fintual|fintual.com|CL
NotCo|notco.com|CL
Buda.com|buda.com|CL
Tenpo|tenpo.cl|CL
Entel|entel.cl|CL
WOM Chile|wom.cl|CL
Banco de Chile|bancochile.cl|CL
Santander Chile|santander.cl|CL
BCI|bci.cl|CL
BancoEstado|bancoestado.cl|CL
Xepelin|xepelin.com|LATAM
iFood|ifood.com.br|BR
QuintoAndar|quintoandar.com.br|BR
Gympass|wellhub.com|BR
Stone|stone.co|BR
Glovo|glovoapp.com|ES
Wallapop|wallapop.com|ES
Typeform|typeform.com|ES
Factorial|factorialhr.es|ES
TravelPerk|travelperk.com|ES
Holded|holded.com|ES
Bankinter|bankinter.com|ES
BBVA|bbva.com|ES
Santander|santander.com|ES
CaixaBank|caixabank.com|ES
Banco Sabadell|bancsabadell.com|ES
Openbank|openbank.es|ES
Idealista|idealista.com|ES
Jobandtalent|jobandtalent.com|ES
Fever|feverup.com|ES
Devo|devo.com|ES
Paack|paack.co|ES
Clarity AI|clarity.ai|ES
Seedtag|seedtag.com|ES
Telefónica|telefonica.com|ES
Inditex|inditex.com|ES
Amadeus|amadeus.com|ES
Repsol|repsol.com|ES
Iberdrola|iberdrola.com|ES
Naturgy|naturgy.com|ES
Indra|indracompany.com|ES
Mercadona|mercadona.es|ES
Sngular|sngular.com|ES
Banorte|banorte.com|MX
Citibanamex|banamex.com|MX
BBVA México|bbva.mx|MX
HSBC México|hsbc.com.mx|MX
Coppel|coppel.com|MX
Liverpool|liverpool.com.mx|MX
Femsa|femsa.com|MX
Bimbo|grupobimbo.com|MX
Telcel|telcel.com|MX
Volaris|volaris.com|MX
Vtex|vtex.com|LATAM
Wolox|wolox.com.ar|AR
Coderhouse|coderhouse.com|AR
Wizeline|wizeline.com|MX
Crehana|crehana.com|PE
Interbank|interbank.pe|PE
BCP|viabcp.com|PE
Yape|yape.com.pe|PE
Scotiabank Perú|scotiabank.com.pe|PE
Banco de Crédito BCP|bcp.com.pe|PE
Rimac|rimac.com|PE
Credicorp|credicorp.com|PE
Banco Pichincha|pichincha.com|EC
Produbanco|produbanco.com|EC
Banco Guayaquil|bancoguayaquil.com|EC
Banistmo|banistmo.com|PA
Banco General|bgeneral.com|PA
Bladex|bladex.com|PA
Banco Nacional de Costa Rica|bncr.fi.cr|CR
BAC Credomatic|baccredomatic.com|CR
Banco Popular Dominicano|popularenlinea.com|DO
Banreservas|banreservas.com.do|DO
Banco Itaú Argentina|itau.com.ar|AR
Banco Galicia|galicia.ar|AR
Banco Macro|macro.com.ar|AR
Brubank|brubank.com|AR
Pomelo|pomelo.la|AR
Lemon|lemon.me|AR
Ripio|ripio.com|AR
Belo|belo.app|AR
`.trim().split("\n").map((l) => l.split("|"))

const PATHS = ["/trabaja-con-nosotros", "/careers", "/empleo", "/jobs", "/trabaje-con-nosotros", "/carreras", "/talento", "/es/careers", "/empleos", "/trabaja-con-nosotros/oportunidades", "/personas/trabaja-con-nosotros"]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CAREER_PATH = /(trabaj|carrer|empleo|talent|jobs|vacan|oportunidad|unete|join|work-with|carreras|trabajo)/i
const isCareers = (u) => { try { const x = new URL(u); const segs = x.pathname.split("/").filter(Boolean); return segs.length <= 4 && !/locations?|services|mantenimiento|blog|noticias/i.test(x.pathname) && (CAREER_PATH.test(x.pathname) || /^(careers?|jobs?|empleos?|trabaja|carrera|talento|trabajaconnosotros)[.-]/i.test(x.host) || /magneto365\.com\/co\/(empresas|trabajos)/.test(x.href)) } catch { return false } }
const JOBISH = /vacante|empleo|careers?|trabaja|oportunidades|jobs?|carreras|talento|únete|unete/i
async function get(url) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(15000) })
    const t = r.ok ? (await r.text()).slice(0, 200000) : ""
    return { ok: r.ok, status: r.status, url: r.url, text: t }
  } catch { return { ok: false, status: 0, url, text: "" } }
}
async function careersFor(domain) {
  const bare = domain.replace(/^www\./, "")
  const hosts = domain.split(".").length > 2 && !/^(www|careers)/.test(domain) ? [domain] : [`www.${bare}`, bare]
  let first = await get(`https://${hosts[0]}`)
  if (!first.ok && hosts[1]) first = await get(`https://${hosts[1]}`)
  if (!first.ok) return undefined
  const origin = new URL(first.url).origin
  // 1) un enlace de la portada que hable de empleo
  const m = [...first.text.matchAll(/href=["']([^"'#]+)["'][^>]*>([^<]{0,60})</gi)].find((x) => /trabaja con nosotros|trabaje con nosotros|empleo|careers|carreras|vacantes|únete|unete|work with us|join us/i.test(x[2]) || /(careers|trabaja|empleo|vacantes|jobs)/i.test(x[1]))
  if (m) { try { const u = new URL(m[1], origin); if (/^https?:$/.test(u.protocol)) { const g = await get(u.href); if (g.ok && isCareers(g.url)) return g.url } } catch {} }
  // 2) rutas comunes
  for (const p of PATHS) { await sleep(400); const g = await get(origin + p); if (g.ok && JOBISH.test(g.text.slice(0, 20000))) return g.url }
  return null
}

const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const existing = new Set((await sql`select lower(name) n from company_candidates`).map((r) => r.n))
const bySource = new Set((await sql`select lower(coalesce(name,'')) n from source_companies`).map((r) => r.n))
let added = 0, found = 0
for (const [name, domain, country] of LIST) {
  if (existing.has(name.toLowerCase()) || bySource.has(name.toLowerCase())) continue
  const url = await careersFor(domain)
  await sleep(600)
  const hasPage = !!url
  const alive = url !== undefined // undefined = el dominio no respondió (puede ser un bloqueo a bots): se guarda sin dominio y su botón lleva a LinkedIn
  console.log((hasPage ? "✔ " : alive ? "· " : "✗ ") + name.padEnd(28), url ?? (alive ? "(sin página de empleo propia hallada)" : "(el dominio no responde)"))
  if (hasPage) found++
  if (!DRY) { await sql`insert into company_candidates (name, domain, country, origin, status, careers_url) values (${name}, ${alive ? domain : null}, ${country === "LATAM" ? null : country}, 'directorio-2026-12-27', ${hasPage ? "pagina_hallada" : alive ? "dominio_hallado" : "descubierta"}, ${hasPage ? url : null}) on conflict do nothing`; added++ }
}
console.log(`\nagregadas ${added}; con página de empleo ${found}`)
await sql.end()
