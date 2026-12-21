"use client"

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import Link from "next/link"
import { ArrowUpIcon, CheckIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react"
import { useAutoAnimate } from "@formkit/auto-animate/react"
import { AccountMenu } from "@/components/auth/account-menu"
import { NotificationsBell } from "@/components/notifications/notifications-bell"
import { Logo } from "@/components/brand/logo"
import { Rise } from "@/components/motion/rise"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PillTabsList, PillTabsTrigger } from "@/components/pill-tabs"
import { AddLink } from "@/components/jobs/link-box"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { SavedTab } from "@/components/jobs/saved-tab"
import { SourcesTab } from "@/components/sources/sources-tab"
import { ConsentBanner } from "@/components/privacy/consent-banner"
import { JobCard } from "@/components/jobs/job-card"
import { mineFor, SavedOfferTile, type SavedOffer } from "@/components/jobs/saved-offer"
import { TILE_GRID } from "@/components/tile"
import { ageGroup } from "@/lib/jobs/age-groups"
import { FloatingSearch, useScrollIntent } from "@/components/jobs/floating-search"
import { AppSidebar } from "@/components/jobs/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"
import { DetailPanel, type Selected } from "@/components/jobs/detail-panel"
import { useAccountCountry } from "@/components/auth/account-context"
import { SearchFiltersSheet } from "@/components/jobs/search-filters-sheet"
import { SearchLoading } from "@/components/jobs/search-loading"
import { SearchProfileDrawer } from "@/components/jobs/search-profile-panel"
import { markFirstSearch, shouldAsk, track, useConsent } from "@/lib/events/consent"
import { useMarks } from "@/lib/profile/job-marks"
import { getFilters, type SavedFilters } from "@/lib/profile/saved-filters"
import { useSearchProfile } from "@/lib/profile/search-profile"
import { ALL_REGIONS, defaultRegion, isRegion } from "@/lib/jobs/region"
import type { RankedJob } from "@/lib/jobs/rank"
import { atsBadgeLabel } from "@/lib/ats/badge"

// Frases del cargador de resultados: cuentan, sin tecnicismos, lo que hace la plataforma mientras llegan las ofertas.

const REGION_KEY = "sooosh:region"
type Area = "tecnologia" | "todas"
type Sort = "relevancia" | "recientes" | "encaje"
const TABS = ["ofertas", "guardados", "fuentes"] as const
type Tab = (typeof TABS)[number]

/** Separador de la lista («Últimos 7 días»): ocupa todo el ancho de la cuadrícula o de la columna. */
function DateLabel({ children }: { children: ReactNode }) {
  return (
    <li className="col-span-full pt-2 first:pt-0">
      <h3 className="text-xs text-muted-foreground">{children}</h3>
    </li>
  )
}

/** Escritorio, «Guardados» y «Fuentes»: el mismo orden que el panel izquierdo de «Ofertas» (buscador y, debajo, el contenido, sin cápsula). En móvil y tableta solo deja pasar el contenido. */
function Capsule({ search, children }: { search: ReactNode; children: ReactNode }) {
  if (!search) return <>{children}</>
  return (
    <div className="flex min-h-full flex-col gap-4">
      {search}
      {children}
    </div>
  )
}

const DESKTOP = "(min-width: 80rem)"
/** Escritorio (≥ 1280 px): lista a la izquierda y detalle a la derecha. En el servidor y en pantallas menores es falso (la tarjeta abre otra pantalla). */
function useDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(DESKTOP)
      m.addEventListener("change", cb)
      return () => m.removeEventListener("change", cb)
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  )
}

/** Región inicial: la que la persona eligió antes o, si no, la deducida de su zona horaria e idioma (sin pedir permiso de ubicación). */
function initialRegion(): string {
  try {
    const saved = localStorage.getItem(REGION_KEY)
    if (saved && isRegion(saved)) return saved
  } catch {
    /* sin almacenamiento */
  }
  return defaultRegion(navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone)
}

/**
 * Buscador público de ofertas: región (detectada, editable), texto libre (sin tildes y por significado), modalidad y orden.
 * Si hay un CV en este equipo, cada oferta muestra cuánto encaja (reglas, sin IA).
 */
export function JobSearch() {
  const [region, setRegion] = useState<string | null>(null)
  // Búsqueda en vivo en dos tiempos: `fast` (solo texto, ~200 ms tras la última tecla) y completa (suma el significado, tras una pausa o con Enter).
  const [search, setSearch] = useState<{ q: string; fast: boolean }>({ q: "", fast: false })
  const { q, fast } = search
  const [typed, setTyped] = useState("")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [tab, setTab] = useState<Tab>("ofertas")
  const [savedVersion, setSavedVersion] = useState(0)
  // Las ofertas que la persona agregó por enlace: van de primeras en la cuadrícula y el buscador también las encuentra.
  const [added, setAdded] = useState<SavedOffer[]>([])
  // En «Guardados» y «Fuentes» el mismo buscador filtra lo que hay en esa vista.
  const [find, setFind] = useState("")
  // Total de ofertas que cumplen los filtros y el texto (el número del distintivo inferior).
  const [total, setTotal] = useState<number | null>(null)
  // Antes de que la persona busque o cambie un filtro, el distintivo muestra el total de TODA la plataforma.
  const [platformTotal, setPlatformTotal] = useState<number | null | "error">(null)
  const [filtersTouched, setFiltersTouched] = useState(false)
  const [cvOpen, setCvOpen] = useState(false)
  const [settled, setSettled] = useState("") // clave de la última petición terminada: mientras no coincida con la actual, se está buscando
  const [mode, setMode] = useState("")
  const area: Area = "tecnologia" // la app es solo del sector: no hay «Todas las áreas» (19-dic-2026)
  const [onlyMatches, setOnlyMatches] = useState(false)
  const [onlySaved, setOnlySaved] = useState(false)
  const [onlyCurated, setOnlyCurated] = useState(false)
  const [types, setTypes] = useState<string[]>([])
  const [levels, setLevels] = useState<string[]>([])
  const [skills, setSkills] = useState<string[]>([])
  const [withSalary, setWithSalary] = useState(false)
  // Paginación real (sin texto): cuántas filas se han recorrido y si cada tanda se suma a la lista.
  const [pager, setPager] = useState<{ paged: boolean; consumed: number }>({ paged: false, consumed: 0 })
  const [trending, setTrending] = useState<{ q: string; users: number }[]>([])
  const consent = useConsent()
  const marks = useMarks()
  const anonId = consent.personal ? consent.anonId : null
  const [sort, setSort] = useState<Sort>("relevancia")
  const profile = useSearchProfile()
  const cv = profile?.cv ?? null
  const [jobs, setJobs] = useState<RankedJob[] | null>(null)
  const [error, setError] = useState("")
  // «Reintentar» tras un error o una espera demasiado larga: cambia este número para repetir la misma búsqueda.
  const [attempt, setAttempt] = useState(0)
  // Altas, bajas y cambios de orden de la lista (búsqueda en vivo, descartar una oferta) se animan solos; respeta «reducir movimiento».
  const desktop = useDesktop()
  // El elemento que hace scroll en escritorio (la columna de la lista o la vista de «Guardados»/«Fuentes»); en móvil y tableta es la ventana.
  const [scroller, setScroller] = useState<HTMLElement | null>(null)
  const intent = useScrollIntent(desktop ? scroller : "window")
  const country = useAccountCountry()
  // Escritorio: la oferta que se ve en el panel derecho.
  const [selected, setSelected] = useState<Selected | null>(null)
  const [paging, setPaging] = useState({ key: "", n: 1 })
  const [listRef] = useAutoAnimate({ duration: 180, easing: "ease-out" })

  // La región depende del navegador: se lee después de montar (en el servidor no existe).
  useEffect(() => {
    let alive = true
    Promise.resolve().then(() => {
      if (!alive) return
      setRegion(initialRegion())
      const asked = new URLSearchParams(window.location.search).get("tab")
      if (TABS.includes(asked as Tab)) setTab(asked as Tab)
      // «Aplicar mis filtros al abrir»: lo guardado manda sobre la región y el área recordadas por separado.
      const mine = getFilters()
      if (mine?.auto) {
        setRegion(mine.region)
        setMode(mine.mode)
        setSort(mine.sort)
        setOnlyMatches(mine.onlyMatches)
      }
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const text = typed.trim()
    if (text === "") {
      const t = setTimeout(() => setSearch({ q: "", fast: false }), 0)
      return () => clearTimeout(t)
    }
    // Con 2+ letras aparecen resultados de texto casi al instante; la búsqueda por significado llega tras una pausa.
    const quick = text.length >= 2 ? setTimeout(() => setSearch((s) => (s.q === text && !s.fast ? s : { q: text, fast: true })), 200) : null
    const full = setTimeout(() => setSearch({ q: text, fast: false }), 700)
    return () => {
      if (quick) clearTimeout(quick)
      clearTimeout(full)
    }
  }, [typed])

  useEffect(() => {
    let alive = true
    fetch("/api/jobs/count")
      .then((r) => r.json())
      .then((d: { total?: number }) => alive && setPlatformTotal(typeof d.total === "number" ? d.total : "error"))
      .catch(() => alive && setPlatformTotal("error"))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    fetch("/api/saved")
      .then((r) => r.json())
      .then((d: { offers?: SavedOffer[] }) => alive && setAdded(d.offers ?? []))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [savedVersion])

  // Enter confirma ya la búsqueda completa (sin esperar la pausa).
  const commit = () => setSearch({ q: typed.trim(), fast: false })

  const effectiveSort: Sort = sort === "encaje" && !cv ? "relevancia" : sort
  const baseKey = [region, q, fast, mode, area, effectiveSort, onlyMatches, !!cv, onlySaved, onlyCurated, withSalary, types.join(","), levels.join(","), skills.join(","), marks.saved.join(",")].join("|")
  // «Ver más» pide la tanda siguiente; cualquier cambio de búsqueda o filtro vuelve a la primera.
  const page = paging.key === baseKey ? paging.n : 1
  const requestKey = `${baseKey}|${page}`
  const loading = region !== null && settled !== requestKey

  useEffect(() => {
    if (region === null) return
    const ctrl = new AbortController()
    fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ region, q: q || undefined, fast: fast || undefined, mode: mode || undefined, area, sort: effectiveSort, onlyMatches: !!cv && onlyMatches, curated: onlyCurated || undefined, types: types.length ? types : undefined, levels: levels.length ? levels : undefined, skills: skills.length ? skills : undefined, withSalary: withSalary || undefined, page: page > 1 ? page : undefined, cv: cv ?? undefined, anonId: anonId ?? undefined, savedIds: onlySaved ? marks.saved : undefined }),
      // Si el servidor no responde en 20 s se avisa (con «Reintentar») en vez de dejar el cargador para siempre.
      signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(20_000)]),
    })
      .then(async (r) => {
        const d = await r.json()
        if (!r.ok) throw new Error(d.error ?? "No se pudo buscar.")
        // Con paginación real, cada tanda se suma a lo que ya se ve; si no, la lista se reemplaza.
        setJobs((prev) => (d.paged && page > 1 && prev ? [...prev, ...(d.jobs as RankedJob[]).filter((n) => !prev.some((o) => o.id === n.id))] : d.jobs))
        setPager({ paged: !!d.paged, consumed: typeof d.consumed === "number" ? d.consumed : d.jobs.length })
        setSettled(requestKey)
        setTotal(typeof d.total === "number" ? d.total : d.jobs.length)
        if (!onlySaved && !fast) {
          // Solo la búsqueda completa cuenta como búsqueda (no cada tecla). Medición (solo con consentimiento; `track` no hace nada si no lo hay) y primera búsqueda para pedir el permiso.
          markFirstSearch()
          track("search", { region, area, mode: (mode || null) as "remoto" | "hibrido" | "presencial" | null, sort: effectiveSort, onlyMatches: !!cv && onlyMatches, q: q || null, results: d.jobs.length })
          if (d.jobs.length > 0) track("impressions", { jobIds: d.jobs.slice(0, 60).map((j: { id: string }) => j.id) })
        }
        setError("")
      })
      .catch((e: Error) => {
        if (e.name === "TimeoutError") {
          setError("La búsqueda está tardando demasiado. Inténtalo de nuevo en unos segundos.")
          setSettled(requestKey)
        } else if (e.name !== "AbortError") {
          setError(e.message)
          setSettled(requestKey)
        }
      })
    return () => ctrl.abort()
  }, [region, q, fast, mode, area, effectiveSort, onlyMatches, cv, anonId, onlySaved, onlyCurated, withSalary, types, levels, skills, marks.saved, requestKey, attempt, page])

  // Búsquedas populares de la región (solo las que hicieron 5 o más personas distintas que aceptaron «Para todos»; casi siempre vacío al inicio).
  useEffect(() => {
    if (!region || region === ALL_REGIONS) return
    let alive = true
    fetch(`/api/trending?region=${encodeURIComponent(region)}`)
      .then((r) => r.json())
      .then((d: { searches?: { q: string; users: number }[] }) => alive && setTrending(d.searches ?? []))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [region])

  const changeRegion = (v: string) => {
    setRegion(v)
    try {
      localStorage.setItem(REGION_KEY, v)
    } catch {
      /* sin almacenamiento */
    }
  }

  const changeTab = (v: Tab) => {
    setTab(v)
    setFind("")
    window.history.replaceState(null, "", v === "ofertas" ? "/ofertas" : `/ofertas?tab=${v}`)
  }

  const mine = mode || onlyCurated || onlySaved || (cv && onlyMatches) ? [] : mineFor(added, typed)

  const shownJobs = jobs?.filter((j) => onlySaved || !marks.dismissed.includes(j.id)) ?? []
  // Escritorio: siempre hay una oferta a la vista. Si la persona no ha elegido (o la elegida ya no está en la lista), se muestra la primera.
  const first: Selected | null = mine[0] ? { kind: "saved", id: mine[0].id } : shownJobs[0] ? { kind: "job", id: shownJobs[0].id } : null
  const inList = selected && (selected.kind === "saved" ? mine.some((o) => o.id === selected.id) : shownJobs.some((j) => j.id === selected.id))
  const current = inList ? selected : first

  // Separadores por antigüedad solo cuando la lista va de la más nueva a la más vieja (sin texto de búsqueda, sin orden por encaje ni «Para mí»).
  const byDate = !q && effectiveSort !== "encaje" && !onlyMatches && !onlySaved && !anonId
  const dateOf = (j: RankedJob) => (effectiveSort === "recientes" ? j.createdAt : (j.postedAt ?? j.createdAt))

  const applyFilters = (f: Omit<SavedFilters, "auto">) => {
    changeRegion(f.region)
    setMode(f.mode)
    setSort(f.sort)
    setOnlyMatches(f.onlyMatches)
  }

  // Sin texto ni filtros tocados: total de la plataforma (si no se pudo contar, el de la lista). Después: el de lo que se ve.
  const untouched = typed.trim() === "" && !filtersTouched
  const shown = untouched ? (typeof platformTotal === "number" ? platformTotal : platformTotal === "error" ? total : null) : total

  // Resumen de lo que está activo (la pantalla no muestra los filtros, solo esta línea) y cuántos difieren del arranque.
  const activeFilters = (mode ? 1 : 0) + (onlySaved ? 1 : 0) + (onlyCurated ? 1 : 0) + (cv && onlyMatches ? 1 : 0) + (sort !== "relevancia" ? 1 : 0) + (withSalary ? 1 : 0) + types.length + levels.length + skills.length

  // El buscador con su línea de resumen: centrado arriba en móvil y tableta; en escritorio va en la cabecera del panel izquierdo.
  const renderSearch = (floating: boolean) => (
    <>
          <div className={desktop ? "flex w-full items-center gap-2" : "flex w-full max-w-2xl items-center gap-2"}>
          <div className="relative min-w-0 flex-1">
            <SearchIcon className={desktop ? "pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" : "pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"} aria-hidden />
            <Input
              id={floating ? "buscar-flotante" : "buscar"}
              type="search"
              aria-label={tab === "ofertas" ? "Buscar ofertas" : "Buscar en esta vista"}
              className={desktop ? "h-11 pl-11 text-sm" : "h-13 pl-12 text-base"}
              placeholder={tab === "ofertas" ? "Cargo, empresa o habilidad" : tab === "guardados" ? "Buscar en guardados" : "Empresa, portal o país"}
              value={tab === "ofertas" ? typed : find}
              onChange={(e) => {
                if (tab === "ofertas") setTyped(e.target.value)
                else setFind(e.target.value)
              }}
              onKeyDown={(e) => e.key === "Enter" && commit()}
              enterKeyHint="search"
            />
          </div>
            {tab === "ofertas" && (
              <Button variant="secondary" size="icon-lg" aria-label={activeFilters > 0 ? `Filtros (${activeFilters} activos)` : "Filtros"} className={desktop ? "relative size-11 shrink-0 rounded-full" : "relative size-13 shrink-0 rounded-full"} onClick={() => setFiltersOpen(true)}>
                <SlidersHorizontalIcon aria-hidden />
                {activeFilters > 0 && (
                  <Badge className="absolute -top-1 -right-1 size-4 justify-center px-0 text-xs" aria-hidden>
                    {activeFilters}
                  </Badge>
                )}
              </Button>
            )}
          </div>
          {!desktop && !floating && tab === "ofertas" && trending.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2" aria-label="Búsquedas populares">
              {trending.map((t) => (
                <Button key={t.q} variant="secondary" size="sm" onClick={() => setTyped(t.q)}>
                  {t.q}
                </Button>
              ))}
            </div>
          )}
    </>
  )

  const searchBox = renderSearch(false)
  const onAdded = (kind: "offer" | "company") => {
    setSettled("")
    setAttempt((n) => n + 1)
    setSavedVersion((n) => n + 1)
    if (kind === "offer") changeTab("ofertas")
  }

  const view = (
    <div className="relative flex min-h-dvh w-full flex-col xl:h-dvh">
      <Tabs value={tab} onValueChange={(v) => changeTab(v as Tab)} className="flex-1 gap-0 xl:min-h-0">
      {/* Cabecera: marca y total, las tres vistas y UNA acción principal. En el móvil las vistas bajan a su propia fila. */}
      {!desktop && (
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-background p-2">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-sm font-medium">
            <Logo className="size-5" />
            <span className="sr-only md:not-sr-only">Sooosh</span>
          </Link>
          {shown !== null && (
            <p role="status" className="truncate text-xs text-muted-foreground">
              {shown.toLocaleString("es-CO")} {shown === 1 ? "oferta" : "ofertas"}
            </p>
          )}
        </div>
        <div className="flex items-center justify-end gap-1">
          <AddLink onChange={onAdded} />
          <Button variant="ghost" size="icon" aria-label={cv ? "Mi CV (cargado)" : "Subir mi CV"} onClick={() => setCvOpen(true)}>
            {cv ? <CheckIcon aria-hidden /> : <ArrowUpIcon aria-hidden />}
          </Button>
          <NotificationsBell />
          <AccountMenu />
        </div>
      </header>
      )}

      <main id="contenido" className="relative flex flex-1 flex-col xl:min-h-0">
        <h1 className="sr-only">Buscar ofertas</h1>
        {/* El buscador al centro y, debajo, las tres vistas; luego la cuadrícula. Buscar desde otra vista lleva a «Ofertas». */}
        {!desktop && (
          <div className="flex flex-col items-center gap-2 px-2 pt-8 pb-6">
            {searchBox}
            <PillTabsList className="mt-4">
              <PillTabsTrigger value="ofertas">Ofertas</PillTabsTrigger>
              <PillTabsTrigger value="guardados">Guardados</PillTabsTrigger>
              <PillTabsTrigger value="fuentes">Fuentes</PillTabsTrigger>
            </PillTabsList>
          </div>
        )}
          <TabsContent value="guardados" ref={desktop ? setScroller : undefined} className="w-full px-2 pb-28 xl:min-h-0 xl:overflow-y-auto xl:pb-24">
            <Capsule search={desktop ? searchBox : null}>
              <SavedTab key={savedVersion} query={find} />
            </Capsule>
          </TabsContent>
          <TabsContent value="fuentes" ref={desktop ? setScroller : undefined} className="w-full px-2 pb-28 xl:min-h-0 xl:overflow-y-auto xl:pb-24">
            <Capsule search={desktop ? searchBox : null}>
              <SourcesTab key={savedVersion} query={find} />
            </Capsule>
          </TabsContent>
          <TabsContent value="ofertas" className="flex flex-col xl:min-h-0 xl:flex-1">
        <div className={desktop ? "grid min-h-0 flex-1 grid-cols-10 gap-2 px-2 pb-2" : `flex w-full flex-col gap-6 px-2 pb-28 ${shouldAsk(consent) ? "pb-72" : ""}`}>
        {/* Escritorio: la lista (30 %) y su propio scroll; en móvil y tableta esta capa no existe y todo sigue como una sola columna. */}
        <div ref={desktop ? setScroller : undefined} className={desktop ? "col-span-3 flex min-h-0 flex-col gap-4 overflow-y-auto pb-24" : "contents"}>
        {desktop && <div className="flex flex-col gap-2">{searchBox}</div>}
        <div className={desktop ? "flex flex-col gap-6" : "contents"}>
        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-destructive">
            <p>{error}</p>
            <Button variant="ghost" size="sm" onClick={() => { setError(""); setSettled(""); setAttempt((n) => n + 1) }}>
              Reintentar
            </Button>
          </div>
        )}

        <section aria-label="Resultados" aria-live="polite" aria-busy={loading} className={`flex flex-col transition-opacity duration-150 ${loading && jobs ? "opacity-60" : "opacity-100"}`}>
          {jobs === null && !error ? (
            <SearchLoading />
          ) : jobs && jobs.length === 0 && mine.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sin resultados. Prueba otras palabras o ajusta los filtros.</p>
          ) : (
            <Rise step={1}>
              <ul ref={listRef} className={desktop ? "flex flex-col gap-2" : TILE_GRID}>
                {byDate && mine.length > 0 && <DateLabel>Agregadas por ti</DateLabel>}
                {mine.map((o) => (
                  <li key={o.id} className="min-w-0">
                    <SavedOfferTile o={o} onSelect={desktop ? (id) => setSelected({ kind: "saved", id }) : undefined} active={desktop && current?.kind === "saved" && current.id === o.id} />
                  </li>
                ))}
                {shownJobs.flatMap((j, i) => {
                  const label = byDate ? ageGroup(dateOf(j)) : ""
                  const head = label && label !== (i > 0 ? ageGroup(dateOf(shownJobs[i - 1])) : "") ? [<DateLabel key={`d-${label}-${j.id}`}>{label}</DateLabel>] : []
                  return [
                    ...head,
                    <JobCard
                      key={j.id}
                      job={j}
                      saved={marks.saved.includes(j.id)}
                      onSelect={desktop ? (id) => setSelected({ kind: "job", id }) : undefined}
                      active={desktop && current?.kind === "job" && current.id === j.id}
                      onOpen={() => track("open", { jobId: j.id, position: i, score: j.fit?.score ?? null, match: j.fit ? j.fit.match : null })}
                    />,
                  ]
                })}
              </ul>
            </Rise>
          )}
        </section>

        {jobs && total !== null && (pager.paged ? pager.consumed < total : page < 5 && jobs.length >= 25 * page && total > jobs.length) && (
          <div className="flex justify-center">
            <Button variant="secondary" disabled={loading} onClick={() => setPaging({ key: baseKey, n: page + 1 })}>
              Ver más ofertas · {((pager.paged ? total - pager.consumed : total - jobs.length)).toLocaleString("es-CO")} {(pager.paged ? total - pager.consumed : total - jobs.length) === 1 ? "restante" : "restantes"}
            </Button>
          </div>
        )}

        </div>
        </div>
        {desktop && (
          <section aria-label="Detalle de la oferta" className="col-span-7 min-h-0 overflow-y-auto rounded-2xl bg-card">
            <DetailPanel selected={current} userCountry={country} onClose={() => setSelected(null)} />
          </section>
        )}
        </div>
          </TabsContent>
        {/* El buscador flotante: al subir el scroll reaparece abajo, sin fondo propio. En escritorio queda sobre la columna de la lista; en móvil y tableta, fijo al pie de la pantalla. */}
        <div className={desktop ? "pointer-events-none absolute inset-x-0 bottom-0 z-20 grid grid-cols-10 gap-2 px-2 pb-3" : "pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-2 pb-3"}>
          <FloatingSearch intent={intent} keep={(tab === "ofertas" ? typed : find).trim() !== ""} className={desktop ? (tab === "ofertas" ? "pointer-events-auto col-span-3 flex w-full items-center gap-2" : "pointer-events-auto col-span-10 mx-auto flex w-full max-w-2xl items-center gap-2") : "pointer-events-auto flex w-full max-w-2xl items-center gap-2"}>
            {renderSearch(true)}
          </FloatingSearch>
        </div>
      </main>
      </Tabs>

      {region !== null && (
        <SearchFiltersSheet
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          values={{ region, area, mode: mode as SavedFilters["mode"], sort, onlyMatches, onlySaved, onlyCurated, types, levels, skills, withSalary }}
          total={total}
          onClear={() => {
            setFiltersTouched(true)
            setMode("")
            setSort("relevancia")
            setOnlyMatches(false)
            setOnlySaved(false)
            setOnlyCurated(false)
            setTypes([])
            setLevels([])
            setSkills([])
            setWithSalary(false)
          }}
          hasCv={!!cv}
          savedCount={marks.saved.length}
          onChange={(patch) => {
            setFiltersTouched(true)
            if (patch.region !== undefined) changeRegion(patch.region)
            if (patch.mode !== undefined) setMode(patch.mode)
            if (patch.sort !== undefined) setSort(patch.sort)
            if (patch.onlyMatches !== undefined) setOnlyMatches(patch.onlyMatches)
            if (patch.onlySaved !== undefined) setOnlySaved(patch.onlySaved)
            if (patch.onlyCurated !== undefined) setOnlyCurated(patch.onlyCurated)
            if (patch.types !== undefined) setTypes(patch.types)
            if (patch.levels !== undefined) setLevels(patch.levels)
            if (patch.skills !== undefined) setSkills(patch.skills)
            if (patch.withSalary !== undefined) setWithSalary(patch.withSalary)
          }}
          onApplySaved={(f) => {
            setFiltersTouched(true)
            applyFilters(f)
          }}
        />
      )}

      <SearchProfileDrawer open={cvOpen} onOpenChange={setCvOpen} />
      <ConsentBanner />
    </div>
  )

  // Escritorio: barra lateral | lista | detalle. Abierta desde 1536 px; entre 1280 y 1535 px, reducida a íconos.
  if (!desktop) return view
  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={window.innerWidth >= 1536} className="h-dvh min-h-0 overflow-hidden" style={{ "--sidebar-width": "14rem" } as React.CSSProperties}>
        <AppSidebar tab={tab} onTab={changeTab} total={shown} hasCv={!!cv} onOpenCv={() => setCvOpen(true)} onAdded={onAdded} />
        <SidebarInset className="min-h-0 overflow-hidden">{view}</SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}

export { atsBadgeLabel }
