"use client"

import { daySections, DAY_TITLES, type DaySection } from "@/lib/jobs/day-sections"
import { ShineText } from "@/components/magic/shine-text"
import { onPullRefresh } from "@/lib/client/pull-refresh"
import { forgetShared, sharedGet } from "@/lib/client/shared-get"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { useAutoAnimate } from "@formkit/auto-animate/react"
import { Rise } from "@/components/motion/rise"
import { Button } from "@/components/ui/button"
import { ArrowUpIcon } from "@/components/icons"
import { RED_SOLID_STYLE } from "@/components/magic/tile-badges"
import { MoreSheet } from "@/components/layout/more-sheet"
import { addCollection } from "@/app/mis-ofertas/actions"
import { CollectionDialog } from "@/components/tracking/tracked-offers"
import { getBell } from "@/app/notificaciones/actions"
import { AddLink } from "@/components/jobs/link-box"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import type { Collection } from "@/lib/tracking/collections-shared"
import { NoticesTab } from "@/components/notifications/notices-tab"
import { SavedTab } from "@/components/jobs/saved-tab"
import { SourcesTab } from "@/components/sources/sources-tab"
import { ConsentBanner } from "@/components/privacy/consent-banner"
import { JobCard } from "@/components/jobs/job-card"
import { mineFor, SavedOfferTile, type SavedOffer } from "@/components/jobs/saved-offer"
import { TILE_GRID } from "@/components/tile"
import { ageGroup } from "@/lib/jobs/age-groups"
import { DesktopShell } from "@/components/jobs/desktop-shell"
import { RunsTab } from "@/components/logs/runs-tab"
import { MOBILE_TABS } from "@/components/layout/nav-views"
import { TitleRail } from "@/components/layout/title-rail"
import { DockedSearch, SuperSearch } from "@/components/jobs/super-search"
import { MASTER_GRID, MASTER_LIST } from "@/components/layout/master-detail"
import { Panel } from "@/components/layout/panel"
import { CONSENT_CLEARANCE, FLOATING_CLEARANCE } from "@/lib/layout"
import { DetailPanel, type Selected } from "@/components/jobs/detail-panel"
import { OfferDrawer } from "@/components/jobs/offer-drawer"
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
import { anySignal, timeoutSignal } from "@/lib/util/abort"

// Frases del cargador de resultados: cuentan, sin tecnicismos, lo que hace la plataforma mientras llegan las ofertas.

/** Al cambiar de vista en móvil y tableta el contenido entra con un fundido corto (200 ms); en escritorio no. Respeta «reducir movimiento». */
const ENTER = "max-xl:motion-safe:animate-in max-xl:motion-safe:fade-in-0 max-xl:motion-safe:slide-in-from-bottom-1 max-xl:motion-safe:duration-200"

const YourResume = dynamic(() => import("@/components/cv/your-resume").then((m) => m.YourResume), { loading: () => <SearchLoading /> })

const REGION_KEY = "sooosh:region"
type Area = "tecnologia" | "todas"
type Sort = "relevancia" | "recientes" | "encaje"
const TABS = ["ofertas", "guardados", "avisos", "fuentes", "registros"] as const
type Tab = (typeof TABS)[number]
/** En el móvil «Your resume» y «Ajustes» son pestañas más (en el escritorio siguen siendo sus páginas). */
type MTab = Tab | "resume" | "ajustes"
const MOBILE_ONLY = ["resume", "ajustes"] as const

/** Separador de la lista («Últimos 7 días»): ocupa todo el ancho de la cuadrícula o de la columna. */
/**
 * La lista se dibuja por tandas mientras se baja (30-dic-2026): con «Encontradas hoy» y los tramos anteriores llegaban a ~560 tarjetas y ~14.500 elementos a la vez, y cada letra del
 * buscador tardaba 65–325 ms en pintarse (la pantalla «se perdía» al escribir). Dibujando 40 y sumando 40 al llegar al final, escribir queda fluido y el resultado es el mismo.
 */
const RENDER_STEP = 40

/** Las ofertas agregadas por la persona se ven arriba del feed solo el primer día (el resto, en «Guardados»); cada una lleva su insignia «Agregada por ti», sin rótulo aparte. */
const MINE_FRESH_MS = 86_400_000

function DateLabel({ children }: { children: ReactNode }) {
  return (
    <li className="col-span-full pt-2 first:pt-0">
      <h2 className="text-xs text-muted-foreground">{children}</h2>
    </li>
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
export function JobSearch({ settings }: { /** Ajustes ya armado en el servidor (solo viene con `?tab=ajustes`) */ settings?: ReactNode }) {
  const [region, setRegion] = useState<string | null>(null)
  // Búsqueda en vivo en dos tiempos: `fast` (solo texto, ~200 ms tras la última tecla) y completa (suma el significado, tras una pausa o con Enter).
  const [search, setSearch] = useState<{ q: string; fast: boolean }>({ q: "", fast: false })
  const { q, fast } = search
  const [typed, setTyped] = useState("")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [tab, setTab] = useState<MTab>("ofertas")
  const router = useRouter()
  const [settingsPending, startSettings] = useTransition()
  const [savedVersion, setSavedVersion] = useState(0)
  // Las categorías con que la persona organiza lo guardado: las usan la barra lateral y «Guardados».
  const [categories, setCategories] = useState<Collection[]>([])
  const [category, setCategory] = useState<string | null>(null)
  const [categoriesVersion, setCategoriesVersion] = useState(0)
  const [unreadNow, setUnreadNow] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    sharedGet<{ collections?: Collection[] }>("/api/collections", { fresh: categoriesVersion > 0 })
      .then(({ data: d }) => {
        if (!alive) return
        const list = d?.collections ?? []
        setCategories(list)
        setCategory((c) => (c && !list.some((x) => x.id === c) ? null : c))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [categoriesVersion])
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
  const [addOpen, setAddOpen] = useState(false)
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
  // «Desde tu última visita»: la hora en que la persona dejó la pantalla la vez anterior (solo en este navegador). Se lee una vez; la de esta visita se guarda al salir.
  const [since] = useState<number | null>(() => (typeof window === "undefined" ? null : Number(window.localStorage.getItem("sooosh:lastVisit")) || null))
  // «N nuevas»: cuántas entraron a Sooosh después (cuenta del servidor, no solo las ya cargadas) y si la lista muestra solo esas.
  const [, setNewCount] = useState(0)
  // «Encontradas hoy»: TODO lo que entró a Sooosh desde que empezó el día de la persona hasta este instante. Se pide aparte (sin memoria del servidor) y se repite al volver a la app, al
  // recuperar el foco, al jalar para recargar y cada 5 minutos con la pantalla a la vista, así nunca queda con datos viejos.
  const [today, setToday] = useState<{ groups: { key: DaySection["key"]; jobs: RankedJob[] }[]; asOf: number } | null>(null)
  const [todayTick, setTodayTick] = useState(0)
  // Lo que llegó con la app abierta (otra lectura de «hoy»): no mueve la lista sola; la píldora «N nuevas ofertas» lo suma cuando la persona toca.
  const [incoming, setIncoming] = useState<typeof today>(null)
  const todayKey = useRef("")
  // «Encontradas hoy» no cargó (red caída o espera larga): antes fallaba en silencio y la sección simplemente no aparecía.
  const [todayFailed, setTodayFailed] = useState(false)
  useEffect(() => {
    const bump = () => document.visibilityState === "visible" && setTodayTick((n) => n + 1)
    const timer = window.setInterval(bump, 5 * 60_000)
    document.addEventListener("visibilitychange", bump)
    window.addEventListener("focus", bump)
    window.addEventListener("pageshow", bump)
    window.addEventListener("online", bump)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", bump)
      window.removeEventListener("focus", bump)
      window.removeEventListener("pageshow", bump)
      window.removeEventListener("online", bump)
    }
  }, [])
  const [onlyNew, setOnlyNew] = useState(false)
  // Jalar hacia abajo (app instalada): vuelve a pedir la búsqueda actual.
  useEffect(() => onPullRefresh(() => (setAttempt((n) => n + 1), new Promise((r) => setTimeout(r, 900)))), [])
  // Altas, bajas y cambios de orden de la lista (búsqueda en vivo, descartar una oferta) se animan solos; respeta «reducir movimiento».
  const desktop = useDesktop()
  // El elemento que hace scroll en escritorio (la columna de la lista o la vista de «Guardados»/«Fuentes»); en móvil y tableta es la ventana.
  const [openedAt] = useState(() => Date.now())
  const [scroller, setScroller] = useState<HTMLElement | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [newCategory, setNewCategory] = useState(false)
  const [bellCount, setBellCount] = useState(0)
  useEffect(() => {
    if (desktop) return
    let alive = true
    void getBell().then((d) => alive && d && setBellCount(d.unread)).catch(() => {})
    return () => {
      alive = false
    }
  }, [desktop])
  const country = useAccountCountry()
  // Escritorio: la oferta que se ve en el panel derecho.
  const [selected, setSelected] = useState<Selected | null>(null)
  const [paging, setPaging] = useState({ key: "", n: 1 })
  // Cuántas filas de la lista están dibujadas (por tandas; vuelve al principio al cambiar la búsqueda o los filtros).
  const [rendered, setRendered] = useState({ key: "", n: RENDER_STEP })
  const [listRef] = useAutoAnimate({ duration: 180, easing: "ease-out" })

  // La región depende del navegador: se lee después de montar (en el servidor no existe).
  useEffect(() => {
    let alive = true
    Promise.resolve().then(() => {
      if (!alive) return
      setRegion(initialRegion())
      const asked = new URLSearchParams(window.location.search).get("tab")
      if (TABS.includes(asked as Tab)) setTab(asked as Tab)
      else if (MOBILE_ONLY.includes(asked as (typeof MOBILE_ONLY)[number]) && window.matchMedia("(max-width: 1279px)").matches) setTab(asked as MTab)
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
    sharedGet<{ total?: number }>("/api/jobs/count", { ttlMs: 60_000 })
      .then(({ data: d }) => alive && setPlatformTotal(typeof d?.total === "number" ? d.total : "error"))
      .catch(() => alive && setPlatformTotal("error"))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    sharedGet<{ offers?: SavedOffer[] }>("/api/saved", { fresh: savedVersion > 0 })
      .then(({ data: d }) => alive && setAdded(d?.offers ?? []))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [savedVersion])

  // Enter confirma ya la búsqueda completa (sin esperar la pausa).
  const commit = () => setSearch({ q: typed.trim(), fast: false })

  const effectiveSort: Sort = sort === "encaje" && !cv ? "relevancia" : sort
  const baseKey = [region, q, fast, mode, area, effectiveSort, onlyMatches, !!cv, onlySaved, onlyCurated, withSalary, types.join(","), levels.join(","), skills.join(","), marks.saved.join(","), onlyNew].join("|")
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
      body: JSON.stringify({ region, q: q || undefined, fast: fast || undefined, mode: mode || undefined, area, sort: effectiveSort, onlyMatches: !!cv && onlyMatches, curated: onlyCurated || undefined, types: types.length ? types : undefined, levels: levels.length ? levels : undefined, skills: skills.length ? skills : undefined, withSalary: withSalary || undefined, page: page > 1 ? page : undefined, cv: cv ?? undefined, anonId: anonId ?? undefined, savedIds: onlySaved ? marks.saved : undefined, since: since && !onlySaved && !q ? since : undefined, onlyNew: onlyNew || undefined }),
      // Si el servidor no responde en 20 s se avisa (con «Reintentar») en vez de dejar el cargador para siempre.
      signal: anySignal([ctrl.signal, timeoutSignal(20_000)]),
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
        setNewCount(typeof d.newCount === "number" ? d.newCount : 0)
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
  }, [region, q, fast, mode, area, effectiveSort, onlyMatches, cv, anonId, onlySaved, onlyCurated, withSalary, types, levels, skills, marks.saved, requestKey, attempt, page, since, onlyNew])

  useEffect(() => {
    if (region === null || onlySaved) return
    const ctrl = new AbortController()
    const sections = daySections(new Date())
    fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ region, mode: mode || undefined, area, curated: onlyCurated || undefined, types: types.length ? types : undefined, levels: levels.length ? levels : undefined, skills: skills.length ? skills : undefined, withSalary: withSalary || undefined, cv: cv ?? undefined, ranges: sections.map(({ key, from, to, limit }) => ({ key, from, to, limit })) }),
      cache: "no-store",
      signal: anySignal([ctrl.signal, timeoutSignal(20_000)]),
    })
      .then(async (r) => {
        const d = await r.json()
        if (r.ok && Array.isArray(d.groups)) {
          const next = { groups: d.groups as { key: DaySection["key"]; jobs: RankedJob[] }[], asOf: typeof d.asOf === "number" ? d.asOf : Date.now() }
          // Con otros filtros la lista se reemplaza; con el mismo filtro (volver a la app, cada 5 minutos) lo nuevo queda esperando en la píldora.
          const key = [region, mode, area, onlyCurated, onlySaved, types.join(), levels.join(), skills.join(), withSalary, !!cv].join("|")
          if (todayKey.current !== key) {
            todayKey.current = key
            setToday(next)
            setIncoming(null)
          } else setIncoming(next)
          setTodayFailed(false)
        } else setTodayFailed(true)
      })
      .catch((e) => {
        if (!(e instanceof DOMException && e.name === "AbortError" && ctrl.signal.aborted)) setTodayFailed(true)
      })
    return () => ctrl.abort()
  }, [region, mode, area, onlyCurated, onlySaved, types, levels, skills, withSalary, cv, attempt, todayTick])

  // Búsquedas populares de la región (solo las que hicieron 5 o más personas distintas que aceptaron «Para todos»; casi siempre vacío al inicio).
  useEffect(() => {
    if (!region || region === ALL_REGIONS) return
    let alive = true
    sharedGet<{ searches?: { q: string; users: number }[] }>(`/api/trending?region=${encodeURIComponent(region)}`, { ttlMs: 60_000 })
      .then(({ data: d }) => alive && setTrending(d?.searches ?? []))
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


  const changeTab = (v: MTab) => {
    setTab(v)
    setCategory(null)
    setFind("")
    window.scrollTo(0, 0)
    const url = v === "ofertas" ? "/ofertas" : `/ofertas?tab=${v}`
    // Ajustes se arma en el servidor: se pide la dirección con `?tab=ajustes` (el estado de esta pantalla se conserva) y mientras llega se muestra un esqueleto.
    if (v === "ajustes") startSettings(() => router.replace(url))
    else window.history.replaceState(null, "", url)
  }

  const mineAll = mode || onlyCurated || onlySaved || onlyNew || (cv && onlyMatches) ? [] : mineFor(added, typed)
  // Las agregadas por la persona van arriba, pero solo las 3 más recientes: antes eran TODAS las de 14 días y empujaban «Encontradas hoy» y el resto del feed fuera de la pantalla
  // (Juan, 30-dic-2026: «siempre veo primero las que vinculé yo»). Buscando texto salen todas las que coinciden; el resto vive en «Guardados».
  const mine = typed.trim() ? mineAll : mineAll.filter((o) => openedAt - Date.parse(o.savedAt) < MINE_FRESH_MS)

  const byDate = !q && effectiveSort !== "encaje" && !onlyMatches && !onlySaved && !anonId
  const shownJobs = jobs?.filter((j) => onlySaved || !marks.dismissed.includes(j.id)) ?? []
  // «Encontradas hoy» solo en la lista por fecha (sin texto, sin «solo nuevas»); sus ofertas se quitan de la lista de abajo para no repetirlas.
  const sectioned = !q && effectiveSort !== "encaje" && !onlyMatches && !onlySaved && !onlyNew
  const groups = sectioned && today ? today.groups.map((g) => ({ ...g, jobs: g.jobs.filter((j) => !marks.dismissed.includes(j.id)) })).filter((g) => g.jobs.length > 0) : []
  const groupOf = new Map<string, number>(groups.flatMap((g, gi) => g.jobs.map((j): [string, number] => [j.id, gi])))
  const seenToday = new Set((today?.groups ?? []).flatMap((g) => g.jobs.map((j) => j.id)))
  const incomingCount = sectioned && incoming ? incoming.groups.flatMap((g) => g.jobs).filter((j) => !seenToday.has(j.id) && !marks.dismissed.includes(j.id)).length : 0
  // Móvil: la barra roja «N nuevas ofertas» va pegada al borde de abajo, de lado a lado; el buscador, cuando baja al pie, se sube sobre ella (44 px de la barra + 16 px de margen = `bottom-15`).
  const incomingBar = incomingCount > 0 && !desktop && tab === "ofertas"
  const showIncoming = () => {
    setToday(incoming)
    setIncoming(null)
    if (scroller) scroller.scrollTo({ top: 0, behavior: "smooth" })
    else window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const mergedJobs = [...groups.flatMap((g) => g.jobs), ...shownJobs.filter((j) => !groupOf.has(j.id))]
  // Escritorio: siempre hay una oferta a la vista. Si la persona no ha elegido (o la elegida ya no está en la lista), se muestra la primera.
  // Una sola lista: con orden por fecha las agregadas por la persona se mezclan con el resto por su fecha de publicación (o de guardado); si no, van primero.
  type Row = { kind: "saved"; o: SavedOffer; at: string } | { kind: "job"; j: RankedJob; i: number; at: string; group: number }
  const rows: Row[] = [
    ...[...mine].sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)).map((o): Row => ({ kind: "saved", o, at: o.savedAt })),
    ...mergedJobs.map((j, i): Row => ({ kind: "job", j, i, at: (effectiveSort === "recientes" || groupOf.has(j.id) ? j.createdAt : (j.postedAt ?? j.createdAt)), group: groupOf.get(j.id) ?? -1 })),
  ]
  // Las agregadas por la persona (por enlace o con el Atajo) van SIEMPRE primero, la más reciente arriba: se ordenan por cuándo se guardaron, no por la fecha de publicación (que
  // es manual y poco fiable); el resto se ordena como siempre.
  if (!q && effectiveSort !== "encaje" && !onlyMatches && !onlySaved && (!anonId || groups.length > 0)) rows.sort((a, b) => (a.kind === b.kind ? (a.kind === "job" && b.kind === "job" && a.group !== b.group ? (a.group < 0 ? 1 : b.group < 0 ? -1 : a.group - b.group) : a.kind === "job" && b.kind === "job" && a.group >= 0 ? 0 : Date.parse(b.at) - Date.parse(a.at)) : a.kind === "saved" ? -1 : 1))
  const renderedNow = rendered.key === baseKey ? rendered.n : RENDER_STEP
  // Funciones estables para las tarjetas: así no se vuelven a dibujar (memo) con cada letra que se escribe.
  const selectJob = useCallback((id: string) => setSelected({ kind: "job", id }), [])
  const trackOpen = useCallback((j: RankedJob, position: number) => track("open", { jobId: j.id, position, score: j.fit?.score ?? null, match: j.fit ? j.fit.match : null }), [])
  const sentinelRef = useCallback(
    (el: HTMLLIElement | null) => {
      if (!el) return
      const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setRendered({ key: baseKey, n: renderedNow + RENDER_STEP }), { rootMargin: "800px 0px" })
      io.observe(el)
      return () => io.disconnect()
    },
    [baseKey, renderedNow],
  )
  const first: Selected | null = rows[0] ? (rows[0].kind === "saved" ? { kind: "saved", id: rows[0].o.id } : { kind: "job", id: rows[0].j.id }) : null
  const inList = selected && (selected.kind === "saved" ? mine.some((o) => o.id === selected.id) : shownJobs.some((j) => j.id === selected.id))
  const current = inList ? selected : first

  // Separadores por antigüedad solo cuando la lista va de la más nueva a la más vieja (sin texto de búsqueda, sin orden por encaje ni «Para mí»).

  useEffect(() => {
    const mark = () => window.localStorage.setItem("sooosh:lastVisit", String(Date.now()))
    const onHide = () => document.visibilityState === "hidden" && mark()
    document.addEventListener("visibilitychange", onHide)
    window.addEventListener("pagehide", mark)
    return () => {
      document.removeEventListener("visibilitychange", onHide)
      window.removeEventListener("pagehide", mark)
      mark()
    }
  }, [])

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

  // El buscador va ANCLADO al pie en todos los anchos (Juan, 21-dic-2026); las búsquedas populares quedan arriba, bajo las vistas.
  const searchProps = {
    label: tab === "ofertas" ? "Buscar ofertas" : "Buscar en esta vista",
    placeholder: tab === "ofertas" ? "Cargo, empresa o habilidad" : tab === "guardados" ? "Buscar en guardados" : tab === "avisos" ? "Buscar en tus avisos" : tab === "registros" ? "Buscar por fuente" : "Empresa, portal o país",
    value: tab === "ofertas" ? typed : find,
    onChange: tab === "ofertas" ? setTyped : setFind,
    onEnter: commit,
  }
  const popular = !desktop && tab === "ofertas" && trending.length > 0 && (
    <div className="flex flex-wrap justify-center gap-2" aria-label="Búsquedas populares">
      {trending.map((t) => (
        <Button key={t.q} variant="secondary" size="sm" onClick={() => setTyped(t.q)}>
          {t.q}
        </Button>
      ))}
    </div>
  )

  const onAdded = (kind: "offer" | "company") => {
    setSettled("")
    setAttempt((n) => n + 1)
    forgetShared("/api/saved")
    setSavedVersion((n) => n + 1)
    if (kind === "offer") changeTab("ofertas")
  }

  const view = (
    <div className="relative flex min-h-dvh w-full flex-col xl:h-dvh">
      <Tabs value={tab} onValueChange={(v) => changeTab(v as MTab)} className="flex-1 gap-0 xl:min-h-0">
      {/* Cabecera móvil (Juan, 28-dic-2026): título grande, el súper buscador (que al desplazarse baja al pie) y, en «Ofertas», «Nuevas ofertas» / «Todo». Sin logo ni botón «+»: agregar y filtros viven en el panel de los tres puntos. */}
      {!desktop && (
      <>
      <header className="sticky top-0 z-20 bg-background px-4 pt-6 pb-6">
        <h1 role="status" className="sr-only">{MOBILE_TABS.find((v) => v.id === tab)?.label}</h1>
        {/* La barra de títulos queda fija arriba en TODAS las pestañas (Juan, 30-dic-2026). Es un hijo directo de la página: un sticky solo se pega dentro de su contenedor. */}
        <TitleRail tab={tab} onTab={changeTab} offers={typeof platformTotal === "number" ? platformTotal : null} />
      </header>
      {/* El buscador va debajo, fuera de la barra fija, y conserva su comportamiento (baja al pie al desplazarse). */}
      {tab !== "resume" && tab !== "ajustes" && (
        <div className="px-4 pb-6">
          <DockedSearch keep={!!searchProps.value.trim()} resetKey={tab} bottomClass={incomingBar ? "bottom-15" : "bottom-4"}>
            {(where) => <SuperSearch id={`buscar-${where}`} glass={where === "bottom"} {...searchProps} onMore={() => setMoreOpen(true)} moreBadge={(tab === "ofertas" ? activeFilters : 0) + (unreadNow ?? bellCount)} />}
          </DockedSearch>
        </div>
      )}
      </>
      )}

      {incomingBar && (
        <Button type="button" onClick={showIncoming} style={RED_SOLID_STYLE} className="fixed inset-x-0 bottom-0 z-30 h-11 w-full max-w-none rounded-none text-base font-medium motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 hover:opacity-90">
          <ArrowUpIcon aria-hidden className="size-4" />
          <span className="truncate">{incomingCount.toLocaleString("es-CO")} {incomingCount === 1 ? "nueva oferta" : "nuevas ofertas"}</span>
        </Button>
      )}

      <main id="contenido" className="relative flex flex-1 flex-col xl:min-h-0">
        {desktop && <h1 className="sr-only">Buscar ofertas</h1>}
        {/* El buscador al centro y, debajo, las tres vistas; luego la cuadrícula. Buscar desde otra vista lleva a «Ofertas». */}
        {!desktop && popular && <div className="px-4 pb-4">{popular}</div>}
          <TabsContent value="guardados" className={desktop ? "flex min-h-0 flex-1 flex-col" : `w-full px-4 ${FLOATING_CLEARANCE} ${ENTER}`}>
            <>
              <SavedTab key={savedVersion} query={find} desktop={desktop} category={category} categories={categories} onCategoriesChanged={() => (forgetShared("/api/collections"), setCategoriesVersion((n) => n + 1))} />
            </>
          </TabsContent>
          <TabsContent value="avisos" className={desktop ? "flex min-h-0 flex-1 flex-col" : `w-full px-4 ${FLOATING_CLEARANCE} ${ENTER}`}>
            <NoticesTab query={find} desktop={desktop} onUnread={setUnreadNow} />
          </TabsContent>
          <TabsContent value="resume" className={`w-full overflow-x-clip px-4 ${FLOATING_CLEARANCE} ${ENTER}`}>
            {!desktop && tab === "resume" && <YourResume />}
          </TabsContent>
          <TabsContent value="ajustes" className={`w-full overflow-x-clip px-4 ${FLOATING_CLEARANCE} ${ENTER}`}>
            {!desktop && tab === "ajustes" && (settingsPending || !settings ? <SearchLoading /> : settings)}
          </TabsContent>
          <TabsContent value="registros" className={desktop ? "flex min-h-0 flex-1 flex-col" : `w-full px-4 ${FLOATING_CLEARANCE} ${ENTER}`}>
            <RunsTab query={find} desktop={desktop} />
          </TabsContent>
          <TabsContent value="fuentes" className={desktop ? "flex min-h-0 flex-1 flex-col" : `w-full px-4 ${FLOATING_CLEARANCE} ${ENTER}`}>
            <>
              <SourcesTab key={savedVersion} query={find} desktop={desktop} />
            </>
          </TabsContent>
          <TabsContent value="ofertas" className={`flex flex-col xl:min-h-0 xl:flex-1 ${ENTER}`}>
        <div className={desktop ? MASTER_GRID : `flex w-full flex-col gap-6 px-4 ${shouldAsk(consent) ? CONSENT_CLEARANCE : FLOATING_CLEARANCE}`}>
        {/* Escritorio: la lista (30 %) y su propio scroll; en móvil y tableta esta capa no existe y todo sigue como una sola columna. */}
        <div ref={desktop ? setScroller : undefined} className={desktop ? MASTER_LIST : "contents"}>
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
                {todayFailed && !today && sectioned && (
                  <li className="col-span-full flex flex-wrap items-center gap-x-2 gap-y-1 px-3 text-sm text-muted-foreground">
                    <span>No pudimos cargar lo de hoy.</span>
                    <Button variant="ghost" size="sm" onClick={() => setTodayTick((n) => n + 1)}>
                      Reintentar
                    </Button>
                  </li>
                )}
                {incomingCount > 0 && desktop && (
                  <li className="sticky top-2 z-10 col-span-full flex justify-center xl:top-2">
                    {/* Llegaron ofertas con la app abierta: la píldora las suma arriba, en «Encontradas hoy», y sube la lista (Juan, 30-dic-2026). */}
                    <Button type="button" size="sm" className="rounded-full" onClick={showIncoming}>
                      <ArrowUpIcon aria-hidden className="size-4" />
                      <span className="truncate">{incomingCount.toLocaleString("es-CO")} {incomingCount === 1 ? "nueva oferta" : "nuevas ofertas"}</span>
                    </Button>
                  </li>
                )}
                {rows.slice(0, renderedNow).flatMap((r, k) => {
                  const label = byDate && desktop && groups.length === 0 ? ageGroup(r.at) : ""
                  const gOf = (x: Row | undefined) => (x && x.kind === "job" ? x.group : -2)
                  const gNow = gOf(r)
                  const gPrev = k > 0 ? gOf(rows[k - 1]) : -2
                  const groupHead = gNow !== -2 && gNow !== gPrev && (gNow >= 0 || gPrev >= 0)
                  const head = [
                    ...(groupHead
                      ? [
                          <DateLabel key={`g-${gNow}`}>
                            {gNow < 0 ? "Más antiguas" : `${DAY_TITLES[groups[gNow].key]} · ${groups[gNow].jobs.length}${groups[gNow].key === "hoy" ? ` · hasta las ${new Date(today?.asOf ?? 0).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}` : ""}`}
                          </DateLabel>,
                        ]
                      : []),
                    ...(label && label !== (k > 0 ? ageGroup(rows[k - 1].at) : "") ? [<DateLabel key={`d-${label}-${k}`}>{label}</DateLabel>] : []),
                  ]
                  if (r.kind === "saved")
                    return [
                      ...head,
                      <li key={r.o.id} className="min-w-0">
                        <SavedOfferTile o={r.o} onSelect={(id) => setSelected({ kind: "saved", id })} active={desktop && current?.kind === "saved" && current.id === r.o.id} />
                      </li>,
                    ]
                  const j = r.j
                  return [
                    ...head,
                    <JobCard
                      key={j.id}
                      job={j}
                      saved={marks.saved.includes(j.id)}
                      onSelect={selectJob}
                      active={desktop && current?.kind === "job" && current.id === j.id}
                      position={r.i}
                      onOpen={trackOpen}
                    />,
                  ]
                })}
                {renderedNow < rows.length && <li key={`more-${renderedNow}`} ref={sentinelRef} aria-hidden className="col-span-full h-px" />}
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
          <Panel aria-label="Detalle de la oferta" role="region" className="no-scrollbar col-span-8 my-2 min-h-0 overflow-y-auto">
            <DetailPanel selected={current} userCountry={country} onClose={() => setSelected(null)} />
          </Panel>
        )}
        </div>
          </TabsContent>
      </main>
      </Tabs>

      {!desktop && (
        <>
          <OfferDrawer selected={selected} userCountry={country} onClose={() => setSelected(null)} />
          <AddLink hideTrigger open={addOpen} onOpenChange={setAddOpen} onChange={onAdded} />
          <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} tab={tab} onTab={changeTab} hasCv={!!cv} onOpenCv={() => setCvOpen(true)} categories={categories} category={category} onCategory={(id) => (changeTab("guardados"), setCategory(id))} onNewCategory={() => setNewCategory(true)} onAdd={tab === "ofertas" || tab === "guardados" ? () => setAddOpen(true) : undefined} onFilters={tab === "ofertas" ? () => setFiltersOpen(true) : undefined} filtersActive={tab === "ofertas" ? activeFilters : 0} unread={unreadNow ?? bellCount} />
          <CollectionDialog open={newCategory} onOpenChange={setNewCategory} onSubmit={async (n) => { const r = await addCollection(n); if (r.ok) (forgetShared("/api/collections"), setCategoriesVersion((v) => v + 1)); return r }} />
        </>
      )}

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

  // Escritorio: barra lateral | lista | detalle (docs/DESIGN-SYSTEM.md §4).
  if (!desktop) return view
  return (
    <DesktopShell tab={tab === "resume" || tab === "ajustes" ? "ofertas" : tab} onTab={changeTab} total={shown} hasCv={!!cv} onOpenCv={() => setCvOpen(true)} onAdded={onAdded} categories={categories} category={category} onCategory={(id) => (changeTab("guardados"), setCategory(id))} onCategoriesChanged={() => setCategoriesVersion((n) => n + 1)} unreadNow={unreadNow} search={searchProps} filters={tab === "ofertas" ? { active: activeFilters, onOpen: () => setFiltersOpen(true) } : undefined}>
      {view}
    </DesktopShell>
  )
}

export { atsBadgeLabel }
