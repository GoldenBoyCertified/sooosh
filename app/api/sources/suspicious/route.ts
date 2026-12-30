import { NextResponse } from "next/server"
import { and, desc, eq, ne } from "drizzle-orm"
import { getDb } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { requireAdminAccess } from "@/lib/jobs/admin"
import { isSuspicious } from "@/lib/jobs/suspicious"

/** Ofertas que quedaron FUERA del sector pero cuyo título menciona algo del sector (solo administrador): la cola de revisión «Descartadas sospechosas». */
export async function GET(request: Request) {
  const denied = await requireAdminAccess(request)
  if (denied) return denied
  try {
    const rows = await getDb()
      .select({ title: jobs.title, company: jobs.company, source: jobs.sourceName })
      .from(jobs)
      .where(and(eq(jobs.isTech, false), eq(jobs.roleFamily, "otros"), ne(jobs.status, "oculta")))
      .orderBy(desc(jobs.createdAt))
      .limit(3000)
    const seen = new Set<string>()
    const items = rows
      .filter((r) => isSuspicious(r.title))
      .filter((r) => !seen.has(r.title.toLowerCase()) && seen.add(r.title.toLowerCase()))
      .slice(0, 30)
      .map((r) => `${r.source} · ${r.title} · ${r.company ?? "—"}`)
    return NextResponse.json({ items })
  } catch (e) {
    console.error("[sources suspicious]", e)
    return NextResponse.json({ error: "No se pudo leer la cola." }, { status: 502 })
  }
}
