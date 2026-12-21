// Lee páginas de portafolio de aceleradoras y fondos y suma sus empresas como candidatas.
//   node --env-file=.env.local scripts/portfolios.mjs [--seed] <url> [url…]
import "./ts-alias.mjs"
const { readPage } = await import("../lib/sources/detect.ts")
const { portfolioDomains } = await import("../lib/sources/portfolio.ts")
const seed = process.argv.includes("--seed")
const found = new Map()
for (const url of process.argv.slice(2).filter((a) => !a.startsWith("--"))) {
  try {
    const page = await readPage(url, {})
    const list = portfolioDomains(page.html, page.url)
    console.log(`${String(list.length).padStart(4)}  ${url}`)
    for (const c of list) found.set(c.domain, { ...c, origin: `portafolio:${page.url.hostname}` })
  } catch (e) {
    console.log(`   -  ${url}  (${String(e.message).slice(0, 70)})`)
  }
}
console.log(`Total: ${found.size}`)
console.log([...found.keys()].slice(0, 60).join(" "))
if (seed && found.size) {
  const { getDb } = await import("../lib/db/index.ts")
  const { addCandidates } = await import("../lib/sources/candidates.ts")
  console.log(`Nuevas candidatas: ${await addCandidates(getDb(), [...found.values()])}`)
}
process.exit(0)
