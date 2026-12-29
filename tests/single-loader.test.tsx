import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (f === "ui" || f === "node_modules" ? [] : statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.tsx$/.test(f) ? [join(d, f)] : []))
const files = [...walk("components"), ...walk("app")]

// Juan, 28-dic-2026: «siempre el mismo loader, el de las ofertas; sin esqueletos».
describe("un solo cargador en toda la app", () => {
  it("no quedan esqueletos ni los cargadores retirados (LoadingState, DotLoader, MatrixLoader)", () => {
    for (const f of files) {
      const src = readFileSync(f, "utf8")
      expect(src, f).not.toMatch(/<Skeleton|ListSkeleton|<LoadingState|<DotLoader|<MatrixLoader/)
    }
  })
  it("el cargador de la lista de ofertas es el PageLoader", () => {
    expect(readFileSync("components/jobs/search-loading.tsx", "utf8")).toContain("PageLoader")
  })
  it("ninguna espera suelta de «Spinner + frase» en un párrafo (se usa PageLoader)", () => {
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/<p[^>]*>\s*<Spinner \/>\s*\n?\s*(Buscando|Leyendo (?!\{)|Calculando|Evaluando|Adaptando)/)
  })
})
