// Sondea tableros de Buk (`<empresa>.buk.co/trabaja-con-nosotros`) por nombre de empresa. Identidad de Buk acordada con ellos (ver lib/sources/portals/buk.ts). Un pedido por segundo.
import { writeFileSync } from "node:fs"
import { NAMES } from "./names.mjs"
const UA = "Twitterbot/1.0 (compatible; SoooshBot/0.1; buscador de ofertas)"
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
const slugs = (n) => { const w = fold(n).replace(/[^a-z0-9 ]+/g, " ").trim().split(/\s+/); return [...new Set([w.join(""), w[0]])].filter((x) => x && x.length >= 4) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const hits = []
const seen = new Set()
for (const name of NAMES) for (const s of slugs(name)) {
  if (seen.has(s)) continue; seen.add(s)
  try {
    const r = await fetch(`https://${s}.buk.co/trabaja-con-nosotros`, { headers: { "User-Agent": UA }, redirect: "manual", signal: AbortSignal.timeout(15000) })
    if (r.status === 200) { const t = await r.text(); const n = (t.match(new RegExp(`https://${s}\\.buk\\.co/s/[A-Za-z0-9]+`, "g")) ?? []).length; hits.push({ slug: s, name, links: n }); console.log("HIT", s, n) }
    if ([429, 503].includes(r.status)) await sleep(15000)
  } catch { /* sin respuesta */ }
  await sleep(1000)
}
writeFileSync(process.argv[2] ?? "buk-hits.json", JSON.stringify(hits, null, 1))
console.log("listo", hits.length)
