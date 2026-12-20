"use client"

import { useState } from "react"
import { ExternalLinkIcon, SearchIcon } from "lucide-react"
import { CompactSelect } from "@/components/compact-select"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Item } from "@/components/ui/item"
import type { CompanyCard } from "@/lib/sources/directory"

const PAGE = 30
const ALL = "todos"
const day = (iso: string) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" })
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

/** Tarjeta: nombre, ofertas y países. Lo demás (de dónde salió, cuándo se leyó, fallos) se ve al abrirla. */
function Company({ c, onOpen }: { c: CompanyCard; onOpen: () => void }) {
  return (
    <Item variant="outline" render={<button type="button" onClick={onOpen} />} className="h-full flex-col items-stretch gap-1 text-left hover:bg-muted/40">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-sm font-medium">{c.name}</h3>
        <span className="shrink-0 text-sm font-medium">{c.offers}</span>
      </div>
      <p className="truncate text-xs text-muted-foreground">{c.countries.map((x) => x.name).join(" · ") || "Sin ofertas activas"}</p>
    </Item>
  )
}

function Detail({ c }: { c: CompanyCard }) {
  const rows = [
    ["Plataforma", c.platform],
    ["Ofertas activas", String(c.offers)],
    ["Nuevas en 48 h", String(c.new48)],
    ["Con salario", String(c.salary)],
    ["Última lectura", c.lastReadAt ? day(c.lastReadAt) : "Aún sin leer"],
    ["La seguimos desde", day(c.addedAt)],
    ["Cómo la hallamos", c.origin],
  ]
  return (
    <>
      <dl className="flex flex-col gap-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {c.countries.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Países con ofertas">
          {c.countries.map((x) => (
            <li key={x.name}>
              <Badge variant="secondary">
                {x.name} · {x.n}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {(c.problem || !c.active) && <p className="text-sm text-destructive">{c.active ? c.problem : "Pausada"}</p>}
      {c.url && (
        <a href={c.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "pointer-coarse:h-11" })}>
          <ExternalLinkIcon data-icon="inline-start" aria-hidden />
          <span className="truncate">Abrir tablero</span>
        </a>
      )}
    </>
  )
}

/** Una tarjeta por empresa, con búsqueda por nombre y filtro por país. Se muestran de a 30. */
export function CompanyDirectory({ companies }: { companies: CompanyCard[] }) {
  const [q, setQ] = useState("")
  const [country, setCountry] = useState(ALL)
  const [shown, setShown] = useState(PAGE)
  const [open, setOpen] = useState<CompanyCard | null>(null)
  const countries = [...new Set(companies.flatMap((c) => c.countries.map((x) => x.name)))].sort((a, b) => a.localeCompare(b, "es"))
  const found = companies.filter((c) => fold(`${c.name} ${c.platform}`).includes(fold(q)) && (country === ALL || c.countries.some((x) => x.name === country)))

  return (
    <section className="flex flex-col gap-2" aria-label="Empresas">
      <h2 className="sr-only">Empresas</h2>
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="min-w-48 flex-1 pointer-coarse:h-11">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput aria-label="Buscar empresa" placeholder="Buscar empresa o plataforma" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE) }} />
        </InputGroup>
        <CompactSelect label="País" value={country} onValueChange={(v) => { setCountry(v); setShown(PAGE) }} options={[{ value: ALL, label: "Todos" }, ...countries.map((c) => ({ value: c, label: c }))]} />
      </div>
      {found.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ninguna empresa coincide.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {found.slice(0, shown).map((c) => (
            <li key={c.id} className="min-w-0">
              <Company c={c} onOpen={() => setOpen(c)} />
            </li>
          ))}
        </ul>
      )}
      {found.length > shown && (
        <Button variant="outline" className="w-fit self-center" onClick={() => setShown(shown + PAGE)}>
          Ver más
        </Button>
      )}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>{open?.name}</DialogTitle>
          </DialogHeader>
          {open && <Detail c={open} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}
