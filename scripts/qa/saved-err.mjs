import { makeUser, call, cleanup, sql } from "./lib.mjs"
let u
try {
  u = await makeUser("saved")
  const r0 = await call(u, "GET", "/api/saved"); console.log("vacío", r0.status, r0.text.slice(0, 200))
  await sql`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, origin) values (${u.id}, 'https://example.com/a', 'https://example.com/a', 'Product Designer Sr', 'Acme', '{}'::jsonb, 'texto', 'enlace')`
  const r1 = await call(u, "GET", "/api/saved"); console.log("con oferta {}", r1.status, r1.text.slice(0, 300))
  await sql`update public.tracked_offers set offer = ${sql.json({ title: "Product Designer Sr", company: "Acme", language: "es", requirements: [], niceToHave: [], responsibilities: [], tools: [] })} where user_id = ${u.id}`
  const r2 = await call(u, "GET", "/api/saved"); console.log("con oferta completa", r2.status, r2.text.slice(0, 300))
  const id = (JSON.parse(r2.text).offers[0]).id
  for (const [n, o] of [["vacía", {}], ["año como número", { title: "x", language: "es", yearsExperience: 3 }], ["completa", { title: "x", language: "es", requirements: ["a"] }]]) {
    await sql`update public.tracked_offers set offer = ${sql.json(o)} where user_id = ${u.id}`
    const r = await call(u, "GET", "/api/saved?id=" + id); console.log("detalle con oferta", n, r.status, r.text.slice(0, 120))
  }
} finally { await cleanup() }
