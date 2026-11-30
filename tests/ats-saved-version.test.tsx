import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { atsNotes, isCurrentVersion, savedInfo, type SavedAtsVersion } from "@/lib/ats/saved"
import type { AtsDoc } from "@/lib/ats/model"
import type { VerifyView } from "@/lib/ats/verify"

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

const doc = (over: Partial<AtsDoc> = {}): AtsDoc =>
  ({
    lang: "es",
    langDetection: { lang: "es", confidence: 1 },
    name: "Ana Pérez",
    headline: "Diseñadora",
    contact: "Bogotá | ana@x.com",
    fileRole: "Diseñadora",
    sections: [{ key: "summary", title: "Resumen profesional", blocks: [{ kind: "para", text: "Diseñadora de producto con 5 años." }] }],
    summarySource: "ia",
    warnings: [
      { code: "title-abbrev", message: "Se escribió «Sr.» como «Senior»." },
      { code: "date-year-only", message: "ruido" },
    ],
    ...over,
  }) as unknown as AtsDoc

describe("versión guardada: avisos sacados del documento", () => {
  it("resumen de la IA: lo avisa; cargos abreviados y resumen recortado, también; el resto de avisos no", () => {
    const n = atsNotes(doc())
    expect(n.summary).toBe("Diseñadora de producto con 5 años.")
    expect(n.summaryFromCv).toBe(false)
    expect(n.warnings).toEqual(["Se escribió «Sr.» como «Senior»."])
  })
  it("resumen del propio CV: no hay resumen de IA que avisar", () => {
    const n = atsNotes(doc({ summarySource: "cv" }))
    expect(n.summary).toBeNull()
    expect(n.summaryFromCv).toBe(true)
  })
  it("sin resumen: queda el motivo para avisar que no se inventó uno", () => {
    const n = atsNotes(doc({ summarySource: "none", sections: [] }))
    expect(n.summary).toBeNull()
    expect(n.summaryFromCv).toBe(false)
    expect(n.summaryReason).toBe("no-disponible")
    expect(atsNotes(doc({ summarySource: "none", sections: [] }), "sin-ia").summaryReason).toBe("sin-ia")
  })
})

describe("versión guardada: vigencia y lo que recibe el navegador", () => {
  const view = { percent: 100, validated: true, label: "listo", labelText: "Listo para ATS", disclaimer: "d", groups: [], tips: [], findings: { fail: [], ok: 3, total: 3 } } as unknown as VerifyView
  const v: SavedAtsVersion = { generatedAt: "2026-11-30T20:00:00.000Z", cvValidatedAt: "2026-11-26T10:00:00.000Z", doc: doc(), pdfName: "Ana-Perez.pdf", docxName: "Ana-Perez.docx", pages: 2, view }
  it("vale solo si salió de la validación actual del CV", () => {
    expect(isCurrentVersion(v, "2026-11-26T10:00:00.000Z")).toBe(true)
    expect(isCurrentVersion(v, "2026-11-30T12:00:00.000Z")).toBe(false) // el CV se corrigió y se validó de nuevo
    expect(isCurrentVersion(v, undefined)).toBe(false)
    expect(isCurrentVersion(null, "2026-11-26T10:00:00.000Z")).toBe(false)
  })
  it("al navegador NO le llega el documento (se queda en el servidor): solo nombres, páginas, resultado y avisos", () => {
    const info = savedInfo(v)
    expect(Object.keys(info).sort()).toEqual(["cvValidatedAt", "docxName", "generatedAt", "notes", "pages", "pdfName", "view"])
    expect(JSON.stringify(info)).not.toContain("Bogotá | ana@x.com") // el contacto del documento no viaja
    expect(info.notes.warnings).toHaveLength(1)
  })
})

describe("guardado de la versión: el servidor la arma, la guarda y no guarda archivos", () => {
  const route = read("app/api/ats/route.ts")
  const hook = read("components/ats/use-ats-generation.ts")
  const screen = read("components/ats/ats-screen.tsx")
  const migration = read("db/migrations/0031_cv_ats_version.sql")
  it("la migración solo agrega una columna jsonb con un tope de tamaño, sin tablas nuevas ni archivos", () => {
    expect(migration).toContain("add column if not exists ats_version jsonb")
    expect(migration).toContain("pg_column_size(ats_version) <= 200000")
    expect(migration).not.toMatch(/bytea|storage|create table/i)
  })
  it("al verificar, el SERVIDOR guarda el documento que él mismo armó (no uno enviado por el navegador) y un fallo no rompe la verificación", () => {
    expect(route).toContain("const doc = buildAtsDoc(cv.data, { summary, extras })")
    expect(route).toMatch(/saveAtsVersion\(db, user\.id, \{ generatedAt: new Date\(\)\.toISOString\(\), cvValidatedAt, doc,/)
    expect(route).toContain('.catch((e) => console.error("[ats/verify] no se pudo guardar la versión", e))')
    expect(route).not.toMatch(/body\.doc\b/)
  })
  it("las acciones saved y render-saved exigen sesión, no devuelven el documento y vuelven a armar los archivos", () => {
    expect(route).toContain('body?.action === "saved" || body?.action === "render-saved"')
    expect(route).toContain("Tu sesión terminó. Vuelve a entrar.")
    expect(route).toContain("savedInfo(found.version)")
    expect(route).toContain("renderAtsPdf(found.version.doc), renderAtsDocx(found.version.doc)")
  })
  it("al entrar, la pantalla pregunta por la versión guardada y solo la muestra si es la del CV actual; si no, empieza en reposo", () => {
    expect(hook).toContain('cvValidatedAt ? { k: "restoring" } : { k: "idle" }')
    expect(hook).toContain('info && info.cvValidatedAt === cvValidatedAt ? { k: "saved", info } : { k: "idle" }')
    expect(hook).toContain('p.k === "restoring" ? ')
  })
  it("cancelar una versión NUEVA vuelve a la guardada, no a la pantalla en blanco", () => {
    expect(hook).toContain('previous.current = now.k === "saved" || now.k === "verified" ? now : previous.current')
    expect(hook).toContain("setPhase(previous.current ?? { k: \"idle\" })")
  })
  it("la versión guardada se ve igual que la recién generada y sus archivos se vuelven a armar al descargar (con aviso si falla)", () => {
    expect(screen).toContain('phase.k === "saved" ? phase.info.view')
    expect(screen).toContain("rendered.current ??= renderSavedAtsClient()")
    expect(screen).toContain("toast.error((e as Error).message)")
    expect(screen).toContain("Buscando tu última versión")
  })
  it("el consentimiento y la exportación la mencionan", () => {
    expect(read("docs/CONSENTIMIENTO.md")).toContain("Última versión ATS (30-nov-2026)")
    expect(read("lib/account/export.ts")).toContain("versionAts: r.atsVersion")
  })
})
