"use client"

import { useState } from "react"
import { ExternalLinkIcon, SearchIcon } from "lucide-react"
import { CompactSelect } from "@/components/compact-select"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Item } from "@/components/ui/item"
import type { CompanyCard } from "@/lib/sources/directory"

const PAGE = 30
const ALL = "todos"
const day = (iso: string) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "short" })
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

function Company({ c }: { c: CompanyCard }) {
  return (
    <Item variant="outline" className="h-full flex-col items-stretch gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col leading-snug">
          <h3 className="truncate text-sm font-medium">{c.name}</h3>
          <p className="truncate text-xs text-muted-foreground">{c.platform}</p>
        </div>
        <span className="shrink-0 text-lg font-medium">
          {c.offers}
          <span className="pl-1 text-xs font-normal text-muted-foreground">{c.offers === 1 ? "oferta" : "ofertas"}</span>
        </span>
      </div>
      {c.countries.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Países con ofertas">
          {c.countries.slice(0, 4).map((x) => (
            <li key={x.name}>
              <Badge variant="secondary">
                {x.name} · {x.n}
              </Badge>
            </li>
          ))}
          {c.countries.length > 4 && (
            <li>
              <Badge variant="outline">+{c.countries.length - 4}</Badge>
            </li>
          )}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        {c.lastReadAt ? `Leída el ${day(c.lastReadAt)}` : "Aún sin leer"} · {c.new48} nuevas (48 h) · {c.salary} con salario
      </p>
      <p className="text-xs text-muted-foreground">
        Desde el {day(c.addedAt)}: {c.origin}
      </p>
      {(c.problem || !c.active) && <p className="text-xs text-destructive">{c.active ? c.problem : "Pausada"}</p>}
      {c.url && (
        <a href={c.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm", className: "mt-auto w-fit pointer-coarse:h-11" })}>
          <ExternalLinkIcon data-icon="inline-start" aria-hidden />
          <span className="truncate">Abrir tablero</span>
        </a>
      )}
    </Item>
  )
}

/** Una tarjeta por empresa, con búsqueda por nombre y filtro por país. Se muestran de a 30. */
export function CompanyDirectory({ companies }: { companies: CompanyCard[] }) {
  const [q, setQ] = useState("")
  const [country, setCountry] = useState(ALL)
  const [shown, setShown] = useState(PAGE)
  const countries = [...new Set(companies.flatMap((c) => c.countries.map((x) => x.name)))].sort((a, b) => a.localeCompare(b, "es"))
  const found = companies.filter((c) => fold(`${c.name} ${c.platform}`).includes(fold(q)) && (country === ALL || c.countries.some((x) => x.name === country)))

  return (
    <section className="flex flex-col gap-2" aria-label="Empresas">
      <h2 className="text-base font-medium">Empresas ({found.length})</h2>
      <p className="text-xs text-muted-foreground">Se leen por turnos: una vuelta completa toma uno o dos días.</p>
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
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {found.slice(0, shown).map((c) => (
            <li key={c.id} className="min-w-0">
              <Company c={c} />
            </li>
          ))}
        </ul>
      )}
      {found.length > shown && (
        <Button variant="outline" className="w-fit self-center" onClick={() => setShown(shown + PAGE)}>
          Ver más
        </Button>
      )}
    </section>
  )
}
