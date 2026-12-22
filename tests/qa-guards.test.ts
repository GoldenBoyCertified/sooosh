// Guardas que salieron de la auditoría QA del 22-dic-2026: cada una es un fallo real que se encontró midiendo la app y que no debe volver.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const read = (p: string) => readFileSync(p, "utf8")
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? (n === "ui" || n === "node_modules" ? [] : walk(p)) : /\.tsx$/.test(n) ? [p] : []
  })
const files = [...walk("components"), ...walk("app")]

describe("QA 22-dic-2026", () => {
  it("las etiquetas de menú van dentro de un grupo (Base UI lanza «MenuGroupContext is missing» y el menú «Mover» fallaba)", () => {
    for (const f of files) {
      const s = read(f)
      const labels = (s.match(/<(DropdownMenu|ContextMenu|Menubar)Label\b/g) ?? []).length
      const groups = (s.match(/<(DropdownMenu|ContextMenu|Menubar)Group\b/g) ?? []).length
      if (labels > 0) expect(groups, `${f} usa una etiqueta de menú fuera de un grupo`).toBeGreaterThanOrEqual(labels)
    }
  })

  it("las pestañas de la app son PillTabs, no el TabsList suelto de shadcn (25 px de alto en el móvil)", () => {
    for (const f of files.filter((f) => !f.endsWith("pill-tabs.tsx"))) {
      expect(read(f), `${f} usa TabsList/TabsTrigger sueltos`).not.toMatch(/<Tabs(List|Trigger)\b/)
    }
  })

  it("los campos miden 44 px con puntero táctil", () => {
    expect(read("components/ui/input.tsx")).toContain("pointer-coarse:h-11")
    expect(read("components/ui/native-select.tsx")).toContain("pointer-coarse:h-11")
    expect(read("components/ui/input-group.tsx")).toContain("pointer-coarse:h-11")
  })

  it("el desplegable compacto fuerza los 44 px (`data-[size=default]:h-8` gana en especificidad a `pointer-coarse:h-11` sin el `!`)", () => {
    expect(read("components/compact-select.tsx")).toContain("pointer-coarse:h-11!")
  })

  it("los avisos (Sonner) usan la escala de la app: letra de 14/12 px y botones de 36 px (44 px táctil), no los 13 px y 24 px de la librería", () => {
    const s = read("components/ui/sonner.tsx")
    for (const c of ["title:", "description:", "actionButton:", "cancelButton:"]) expect(s).toContain(c)
    expect(s).toContain("pointer-coarse:h-11!")
  })

  it("el panel de detalle de una oferta guardada se abre aunque sus datos estén incompletos (antes: «No se pudieron leer tus ofertas.»)", () => {
    const s = read("app/api/saved/route.ts")
    expect(s).toContain("offerSchema.safeParse(o.offer)")
  })

  it("un enlace que no se puede interpretar es un error de la persona (422), no del servidor (500)", () => {
    expect(read("lib/offer/add-link.ts")).toContain("Ese enlace no es válido.")
  })
})
