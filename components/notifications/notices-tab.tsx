"use client"

import { PageLoader } from "@/components/common/page-loader"
import { useEffect, useState, useTransition } from "react"
import Link from "next/link"
import { BellIcon, CircleDotIcon, PlusIcon, SlidersHorizontalIcon } from "@/components/icons"
import { toast } from "sonner"
import { readAllNotifications, readNotification, removeAlert, toggleAlert } from "@/app/notificaciones/actions"
import { JobCard } from "@/components/jobs/job-card"
import { useOfferDrawer } from "@/components/jobs/use-offer-drawer"
import { MasterDetail } from "@/components/layout/master-detail"
import { AlertForm, AlertSheet } from "@/components/notifications/alert-sheet"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Switch } from "@/components/ui/switch"
import type { Alert } from "@/lib/alerts/engine"
import { FREQUENCIES, MAX_ALERTS, describeFilters } from "@/lib/alerts/filters"
import type { Notification } from "@/lib/alerts/notifications"
import { fold } from "@/lib/keywords/normalize"
import type { JobCard as JobCardData } from "@/lib/jobs/search"
import { ago } from "@/lib/tracking/relative"

type Sel = { kind: "n" | "a"; id: string } | { kind: "new" }
type Data = { notifications: Notification[]; alerts: Alert[] }

const KIND: Record<Notification["kind"], string> = { alerta: "Alerta", oferta_cerrada: "Oferta cerrada", empresa_nueva: "Empresa que sigues" }
const alertIdOf = (href: string) => /^\/alertas\/([0-9a-f-]{36})/.exec(href)?.[1] ?? null
const freqOf = (a: Alert) => FREQUENCIES.find((f) => f.value === a.frequency)?.label ?? ""

/** Las ofertas abiertas que cumplen una alerta (se piden al abrirla; abrirla las deja leídas). */
function AlertResults({ id }: { id: string }) {
  const { open, drawer } = useOfferDrawer()
  const [state, setState] = useState<{ id: string; jobs: JobCardData[]; unseen: Set<string> } | { id: string; error: string } | null>(null)
  useEffect(() => {
    let alive = true
    fetch(`/api/avisos?alerta=${id}`)
      .then(async (r) => {
        const d = (await r.json()) as { jobs?: JobCardData[]; unseen?: string[]; error?: string }
        if (!r.ok || !d.jobs) throw new Error(d.error)
        if (alive) setState({ id, jobs: d.jobs, unseen: new Set(d.unseen ?? []) })
      })
      .catch((e: Error) => alive && setState({ id, error: e.message || "No pudimos buscar las ofertas de esta alerta." }))
    return () => {
      alive = false
    }
  }, [id])
  if (!state || state.id !== id)
    return (
      <PageLoader label="Buscando las ofertas de tu alerta" messages={["Buscando las ofertas de tu alerta", "Ordenando los resultados"]} />
    )
  if ("error" in state) return <p role="alert" className="text-sm text-destructive">{state.error}</p>
  if (state.jobs.length === 0) return <p className="text-sm text-muted-foreground">Todavía no hay ofertas abiertas que cumplan las condiciones. Te avisaremos en cuanto aparezca una.</p>
  return (
    <section className="flex flex-col gap-2" aria-label="Ofertas que cumplen la alerta">
      <h3 className="text-sm font-medium">
        {state.jobs.length === 100 ? "100 o más" : state.jobs.length} {state.jobs.length === 1 ? "oferta abierta" : "ofertas abiertas"}
        {state.unseen.size > 0 && <span className="font-normal text-muted-foreground"> · {state.unseen.size} {state.unseen.size === 1 ? "nueva" : "nuevas"} desde tu última visita</span>}
      </h3>
      <ul className="flex flex-col gap-2">
        {state.jobs.map((j) => (
          <JobCard key={j.id} job={{ ...j, isNew: state.unseen.has(j.id) }} saved={false} onSelect={(jid) => open({ kind: "job", id: jid })} />
        ))}
      </ul>
      {drawer}
    </section>
  )
}

function AlertDetail({ alert, onChanged, onGone }: { alert: Alert; onChanged: () => void; onGone: () => void }) {
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pending, start] = useTransition()
  if (editing) return (
    <div className="flex flex-col gap-6 p-4">
      <h2 className="text-lg font-medium">Editar alerta</h2>
      <AlertForm key={alert.id} initial={alert} onDone={() => (setEditing(false), onChanged())} onCancel={() => setEditing(false)} />
    </div>
  )
  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg font-medium break-words">{alert.name}</h2>
          <p className="text-xs text-muted-foreground">
            {freqOf(alert)}
            {alert.pausedReason === "inactiva" ? " · Pausada: llevabas 30 días sin abrir tus avisos" : !alert.enabled ? " · Pausada" : ""}
          </p>
        </div>
        <Switch
          checked={alert.enabled}
          disabled={pending}
          aria-label={alert.enabled ? `Pausar la alerta ${alert.name}` : `Activar la alerta ${alert.name}`}
          onCheckedChange={(v) =>
            start(async () => {
              if (await toggleAlert(alert.id, v)) onChanged()
              else toast.error("No pudimos cambiar la alerta. Inténtalo de nuevo.")
            })
          }
        />
      </div>
      <ul className="flex flex-wrap gap-2" aria-label="Condiciones de la alerta">
        {describeFilters(alert.filters).map((c, i) => (
          <li key={`${c}-${i}`}>
            <Badge variant="outline">{c}</Badge>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => setEditing(true)}>
          Editar
        </Button>
        <Button variant="ghost" className="text-muted-foreground" onClick={() => setDeleting(true)}>
          Eliminar
        </Button>
      </div>
      <AlertResults id={alert.id} />
      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar «{alert.name}»?</AlertDialogTitle>
            <AlertDialogDescription>Dejarás de recibir avisos de esta alerta. Las ofertas que ya guardaste no se tocan.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                start(async () => {
                  if (await removeAlert(alert.id)) (onGone(), onChanged())
                  else toast.error("No pudimos eliminar la alerta. Inténtalo de nuevo.")
                })
              }
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function NotificationDetail({ n, onOpenAlert }: { n: Notification; onOpenAlert: (id: string) => void }) {
  const alertId = alertIdOf(n.href)
  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex flex-col gap-1">
        <p className="text-xs text-muted-foreground" suppressHydrationWarning>
          {KIND[n.kind]} · {ago(n.createdAt)}
        </p>
        <h2 className="text-lg font-medium break-words">{n.title}</h2>
        {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
      </div>
      <div>
        {alertId ? (
          <Button onClick={() => onOpenAlert(alertId)}>Ver ofertas encontradas</Button>
        ) : (
          <Link href={n.href} className={buttonVariants()}>
            <span className="truncate">Abrir</span>
          </Link>
        )}
      </div>
    </div>
  )
}

/** Vista «Avisos»: notificaciones y alertas en una lista, con el detalle (la oferta, o la alerta con su editor y sus ofertas) al lado. En móvil cada fila abre su página. */
export function NoticesTab({ query, desktop = false, onUnread }: { query: string; desktop?: boolean; /** cuántas notificaciones siguen sin leer (para el contador de la barra lateral) */ onUnread?: (n: number) => void }) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState("")
  const [version, setVersion] = useState(0)
  const [sel, setSel] = useState<Sel | null>(null)
  const [sheet, setSheet] = useState(false)
  const [pending, start] = useTransition()
  const reload = () => setVersion((v) => v + 1)

  useEffect(() => {
    let alive = true
    fetch("/api/avisos")
      .then(async (r) => {
        const d = (await r.json()) as Partial<Data>
        if (!r.ok || !d.notifications || !d.alerts) throw new Error()
        if (alive) (setData({ notifications: d.notifications, alerts: d.alerts }), onUnread?.(d.notifications.filter((n) => !n.read).length))
      })
      .catch(() => alive && setError("No se pudieron leer tus avisos."))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onUnread` cambia en cada render del padre
  }, [version])

  const needle = fold(query.trim())
  const notifications = data?.notifications.filter((n) => fold(`${n.title} ${n.body}`).includes(needle)) ?? []
  const nothing = !needle && !!data && data.notifications.length === 0 && data.alerts.length === 0
  const alerts = data?.alerts.filter((a) => fold(`${a.name} ${describeFilters(a.filters).join(" ")}`).includes(needle)) ?? []
  const unread = data?.notifications.filter((n) => !n.read).length ?? 0
  const first: Sel | null = notifications[0] ? { kind: "n", id: notifications[0].id } : alerts[0] ? { kind: "a", id: alerts[0].id } : null
  const exists = !!sel && (sel.kind === "new" || (sel.kind === "n" ? notifications.some((n) => n.id === sel.id) : alerts.some((a) => a.id === sel.id)))
  const current = exists ? sel : first
  const openNotification = (n: Notification) => {
    setSel({ kind: "n", id: n.id })
    if (!n.read) void readNotification(n.id).then(reload)
  }
  const full = (data?.alerts.length ?? 0) >= MAX_ALERTS

  const list = (
    <div className="flex flex-col gap-6">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!data && !error && (
        <PageLoader label="Leyendo tus avisos" messages={["Leyendo tus avisos", "Ordenando por fecha"]} />
      )}
      {data && nothing && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BellIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Aún no tienes avisos</EmptyTitle>
            <EmptyDescription>Crea una alerta y te avisamos aquí cuando aparezcan ofertas que cumplan lo que buscas.</EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => (desktop ? setSel({ kind: "new" }) : setSheet(true))}>
            <PlusIcon data-icon="inline-start" aria-hidden />
            <span>Crear alerta</span>
          </Button>
        </Empty>
      )}
      {data && !nothing && (
        <section className="flex flex-col gap-2" aria-label="Notificaciones">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium">Notificaciones{unread > 0 ? ` (${unread})` : ""}</h2>
            {unread > 0 && (
              <Button variant="ghost" size="sm" className="text-muted-foreground" disabled={pending} onClick={() => start(async () => (await readAllNotifications(), reload()))}>
                Marcar leídas
              </Button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-muted-foreground">{needle ? "Nada coincide." : "Te avisaremos aquí cuando aparezcan ofertas que cumplan tus alertas, o cuando una oferta guardada cierre."}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {notifications.map((n) => {
                const tile = <Tile glyph={BellIcon} eyebrow={KIND[n.kind]} when={ago(n.createdAt)} title={n.title} detail={n.body} datum={n.read ? "Leída" : "Sin leer"} badges={!n.read ? [{ key: "unread", label: "Sin leer", icon: CircleDotIcon, tone: "accent" }] : []} active={desktop && current?.kind === "n" && current.id === n.id} />
                return (
                  <li key={n.id} className="min-w-0">
                    {desktop ? (
                      <button type="button" className={TILE_TRIGGER} aria-current={(current?.kind === "n" && current.id === n.id) || undefined} onClick={() => openNotification(n)}>
                        {tile}
                      </button>
                    ) : (
                      <Link href={n.href} onClick={() => void readNotification(n.id, n.href)} className={TILE_TRIGGER}>
                        {tile}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
      {data && !nothing && (
        <section className="flex flex-col gap-2" aria-label="Alertas">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium">
              Alertas <span className="font-normal text-muted-foreground">· {data.alerts.length} de {MAX_ALERTS}</span>
            </h2>
            <Button variant="ghost" size="sm" disabled={full} onClick={() => (desktop ? setSel({ kind: "new" }) : setSheet(true))}>
              <PlusIcon aria-hidden />
              Nueva
            </Button>
          </div>
          {alerts.length === 0 ? (
            <p className="text-xs text-muted-foreground">{needle ? "Nada coincide." : "Crea una alerta con el país, la modalidad, el contrato o el cargo que buscas."}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {alerts.map((a) => {
                const tile = <Tile glyph={SlidersHorizontalIcon} eyebrow={freqOf(a)} title={a.name} detail={describeFilters(a.filters).join(" · ")} datum={a.enabled ? "Activa" : "Pausada"} active={desktop && current?.kind === "a" && current.id === a.id} />
                return (
                  <li key={a.id} className="min-w-0">
                    {desktop ? (
                      <button type="button" className={TILE_TRIGGER} aria-current={(current?.kind === "a" && current.id === a.id) || undefined} onClick={() => setSel({ kind: "a", id: a.id })}>
                        {tile}
                      </button>
                    ) : (
                      <Link href={`/alertas/${a.id}`} className={TILE_TRIGGER}>
                        {tile}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  )

  if (!desktop)
    return (
      <>
        {list}
        {sheet && <AlertSheet key={version} open onOpenChange={(o) => (!o && setSheet(false), reload())} initial={null} />}
      </>
    )

  const selectedAlert = current?.kind === "a" ? data?.alerts.find((a) => a.id === current.id) : undefined
  const selectedNotice = current?.kind === "n" ? data?.notifications.find((n) => n.id === current.id) : undefined
  return (
    <MasterDetail
      label="Detalle del aviso"
      list={list}
      detail={
        current?.kind === "new" ? (
          <div className="flex flex-col gap-6 p-4">
            <h2 className="text-lg font-medium">Nueva alerta</h2>
            <AlertForm key={version} initial={null} onDone={() => (setSel(null), reload())} onCancel={() => setSel(null)} />
          </div>
        ) : selectedAlert ? (
          <AlertDetail key={selectedAlert.id} alert={selectedAlert} onChanged={reload} onGone={() => setSel(null)} />
        ) : selectedNotice ? (
          <NotificationDetail n={selectedNotice} onOpenAlert={(id) => setSel({ kind: "a", id })} />
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BellIcon aria-hidden />
              </EmptyMedia>
              <EmptyTitle>Sin avisos por ahora</EmptyTitle>
              <EmptyDescription>Crea una alerta y te avisamos aquí cuando aparezcan ofertas que cumplan lo que buscas.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )
      }
    />
  )
}
