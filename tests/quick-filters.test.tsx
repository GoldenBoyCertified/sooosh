import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { QuickFilters } from "@/components/jobs/quick-filters"

describe("filtros rápidos del móvil", () => {
  const html = (p: Partial<Parameters<typeof QuickFilters>[0]> = {}) => renderToStaticMarkup(<QuickFilters mode="" withSalary={false} onMode={() => {}} onSalary={() => {}} {...p} />)
  it("son interruptores con nombre en español y objetivo táctil de 44 px", () => {
    const h = html()
    for (const t of ["Remoto", "Con salario", 'aria-pressed="false"', "pointer-coarse:h-11", 'aria-label="Filtros rápidos"']) expect(h).toContain(t)
  })
  it("marca el activo", () => {
    expect(html({ mode: "remoto" }).match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html({ mode: "remoto", withSalary: true }).match(/aria-pressed="true"/g)).toHaveLength(2)
    expect(html()).not.toContain("Híbrido")
  })
})
