// Mide cuántos avisos del sitemap de Magneto son de tecnología según el título de la dirección y cuántos ya están guardados (solo lectura).
import "../ts-alias.mjs"
const { MAGNETO } = await import("../../lib/sources/portals/portal.ts")
const { classifyRole } = await import("../../lib/jobs/classify.ts")
const { parseSitemap } = await import("../../lib/sources/portals/sitemap.ts")
const { normalizeSourceUrl } = await import("../../lib/jobs/url.ts")
const postgres = (await import("postgres")).default
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const xml = await (await fetch(MAGNETO.sitemaps[0], { headers: { "User-Agent": "SoooshBot/0.1" } })).text()
const all = parseSitemap(xml).entries.filter((e) => MAGNETO.jobUrl.test(e.loc))
const tech = all.filter((e) => classifyRole({ title: MAGNETO.titleFromUrl(e.loc) }).tech)
const have = new Set((await sql`select source_url as url from jobs where source_key='portal:magneto'`).map((r) => r.url))
console.log({ sitemap: all.length, tech: tech.length, techPendientes: tech.filter((e) => !have.has(normalizeSourceUrl(e.loc).url)).length, guardadas: have.size })
const sample = all.filter((e) => !tech.includes(e)).sort(() => Math.random() - 0.5).slice(0, 40).map((e) => MAGNETO.titleFromUrl(e.loc))
console.log(sample.join(" | "))
await sql.end()
