"use client"

import type { ComponentType, ReactNode } from "react"
import { FloatingDrawerContent } from "@/components/jobs/floating-drawer"
import { SavedFiltersBar } from "@/components/jobs/saved-filters-bar"
import { Switch } from "@/components/motion/motion-switch"
import { SettingSelect } from "@/components/setting-select"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { EMPLOYMENT_FILTERS, LEVEL_FILTERS, SKILL_FILTERS } from "@/lib/jobs/filters"
import { REGION_OPTIONS } from "@/lib/jobs/geo"
import { ALL_REGIONS } from "@/lib/jobs/region"
import type { SavedFilters } from "@/lib/profile/saved-filters"

export const MODE_LABEL: Record<string, string> = { remoto: "Remoto", hibrido: "Híbrido", presencial: "Presencial" }

export type FilterValues = Omit<SavedFilters, "auto"> & { onlySaved: boolean; onlyCurated: boolean; types: string[]; levels: string[]; skills: string[]; withSalary: boolean }

type Props = {
  values: FilterValues
  hasCv: boolean
  savedCount: number
  /** cuántas ofertas cumplen los filtros ahora (el botón de abajo) */
  total: number | null
  onChange: (patch: Partial<FilterValues>) => void
  onApplySaved: (f: Omit<SavedFilters, "auto">) => void
  onClear: () => void
  onClose: () => void
  /** título y descripción del Drawer (inyectados para poder probar el panel sin él) */
  shell: { Title: ComponentType<{ className?: string; children?: ReactNode }>; Description: ComponentType<{ className?: string; children?: ReactNode }> }
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
    </section>
  )
}

function Chips({ label, options, value, onChange, multiple = true }: { label: string; options: readonly { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; multiple?: boolean }) {
  return (
    <ToggleGroup multiple={multiple} variant="outline" size="sm" aria-label={label} className="w-full flex-wrap" value={value} onValueChange={(v) => onChange(v as string[])}>
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} className="pointer-coarse:min-h-11">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

const row = "flex items-center justify-between gap-3 text-sm"

/** El contenido del panel de filtros (aparte del Drawer para poder probarlo). Espaciado de paneles: 24 px entre bloques y 8 px dentro de cada uno. */
export function FiltersPanel({ values, hasCv, savedCount, total, onChange, onApplySaved, onClear, onClose, shell: { Title, Description } }: Props) {
  const regions = [{ value: ALL_REGIONS, label: "Todas las regiones" }, ...REGION_OPTIONS.map((r) => ({ value: r.code, label: r.name }))]
  const sorts = [
    { value: "relevancia", label: "Relevancia" },
    { value: "recientes", label: "Más recientes" },
    ...(hasCv ? [{ value: "encaje", label: "Encaje con mi CV" }] : []),
  ]
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <div className="flex min-h-0 flex-1 flex-col gap-6 no-scrollbar overflow-y-auto overflow-x-hidden">
        <div className="flex flex-col gap-1">
          <Title className="text-lg">Filtros</Title>
          <Description className="text-xs">Las ofertas se actualizan mientras eliges.</Description>
        </div>

        <div className="flex flex-col gap-2">
          <SettingSelect label="Región" options={regions} value={values.region} onValueChange={(v) => onChange({ region: v })} />
          <SettingSelect label="Ordenar por" options={sorts} value={values.sort} onValueChange={(v) => onChange({ sort: v as FilterValues["sort"] })} />
        </div>
        <Separator />

        <Section title="Modalidad">
          <Chips label="Modalidad" multiple={false} options={Object.entries(MODE_LABEL).map(([value, label]) => ({ value, label }))} value={values.mode ? [values.mode] : []} onChange={(v) => onChange({ mode: (v[0] ?? "") as FilterValues["mode"] })} />
        </Section>
        <Section title="Tipo de contrato">
          <Chips label="Tipo de contrato" options={EMPLOYMENT_FILTERS.map((e) => ({ value: e.id, label: e.label }))} value={values.types} onChange={(v) => onChange({ types: v })} />
        </Section>
        <Section title="Nivel de experiencia">
          <Chips label="Nivel de experiencia" options={LEVEL_FILTERS.map((l) => ({ value: l.id, label: l.label }))} value={values.levels} onChange={(v) => onChange({ levels: v })} />
        </Section>
        <Section title="Habilidades" hint="Ofertas que pidan cualquiera de las que elijas.">
          <Chips label="Habilidades" options={SKILL_FILTERS.map((s) => ({ value: s, label: s }))} value={values.skills} onChange={(v) => onChange({ skills: v })} />
        </Section>
        <Separator />

        <div className="flex flex-col gap-2">
          <label htmlFor="f-salary" className={row}>
            Solo con salario publicado
            <Switch id="f-salary" checked={values.withSalary} onCheckedChange={(v) => onChange({ withSalary: v })} />
          </label>
          <label htmlFor="f-match" className={row}>
            {hasCv ? "Solo con match" : "Solo con match (requiere tu CV)"}
            <Switch id="f-match" checked={hasCv && values.onlyMatches} disabled={!hasCv} onCheckedChange={(v) => onChange({ onlyMatches: v })} />
          </label>
          <label htmlFor="f-curated" className={row}>
            Solo seleccionadas por Sooosh
            <Switch id="f-curated" checked={values.onlyCurated} onCheckedChange={(v) => onChange({ onlyCurated: v })} />
          </label>
          {savedCount > 0 && (
            <label htmlFor="f-saved" className={row}>
              Solo mis guardadas ({savedCount})
              <Switch id="f-saved" checked={values.onlySaved} onCheckedChange={(v) => onChange({ onlySaved: v })} />
            </label>
          )}
        </div>
        <Separator />

        <SavedFiltersBar current={values} onApply={onApplySaved} />
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onClear}>
          Limpiar
        </Button>
        <Button className="flex-1" onClick={onClose}>
          {total === null ? "Ver ofertas" : `Ver ${total.toLocaleString("es-CO")} ${total === 1 ? "oferta" : "ofertas"}`}
        </Button>
      </div>
    </div>
  )
}

/** Todos los filtros del buscador en un panel lateral derecho (el mismo tipo de panel que «Mi CV»). */
export function SearchFiltersSheet({ open, onOpenChange, ...panel }: Omit<Props, "onClose" | "shell"> & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} swipeDirection="right">
      <FloatingDrawerContent>
        <FiltersPanel {...panel} shell={{ Title: DrawerTitle, Description: DrawerDescription }} onClose={() => onOpenChange(false)} />
      </FloatingDrawerContent>
    </Drawer>
  )
}
