"use client"

import { LinkIcon } from "@/components/icons"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { toast } from "sonner"
import { trackOffer } from "@/app/mis-ofertas/actions"
import { StagesTrace } from "@/components/ats/ats-stages"
import { ApplyIcon } from "@/components/jobs/apply-icon"
import { OfferFacts, OfferList, OfferSkills } from "@/components/offers/offer-summary"
import { GhostNote } from "@/components/jobs/ghost-note"
import { assessGhost } from "@/lib/jobs/ghost"
import { eligibility, languageIssues, languageMessage } from "@/lib/jobs/gates"
import { OfferDescription, OfferHeader, OfferPage, OfferToolbar } from "@/components/offers/offer-page"
import { AdaptDrawer, AdaptPanel, CvChoice, useOfferAdapt } from "@/components/offers/offer-adapt"
import { UploadCvPrompt } from "@/components/offers/upload-cv-prompt"
import { BookmarkletInstall } from "@/components/steps/step-offer"
import { Button, buttonVariants } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Tabs } from "@/components/ui/tabs"
import { PillTabsList, PillTabsTrigger } from "@/components/pill-tabs"
import { Textarea } from "@/components/ui/textarea"
import { applyCta, applyHint, applyLabel, applyShort, emailsOf } from "@/lib/jobs/apply"
import { OfferActionBar } from "@/components/offers/offer-action-bar"
import { ApplyEmailPanel } from "@/components/jobs/apply-email-panel"
import type { FitSummary } from "@/lib/jobs/fit-summary"
import { buildFacts } from "@/lib/jobs/facts"
import type { OfferCard } from "@/lib/jobs/offer-card"
import { offerToText } from "@/lib/jobs/prefill"
import { fixImportedIdentity } from "@/lib/offer/imported-identity"
import { BOOKMARKLET_VERSION } from "@/lib/offer/bookmarklet"
import { captureImportedFromLocation, decodeImportHash, type ImportedOffer } from "@/lib/offer/imported"
import { useSearchProfile } from "@/lib/profile/search-profile"
import { OFFER_MAX_CHARS, OFFER_MIN_CHARS, type Offer } from "@/lib/schemas/offer"
import { readNdjson } from "@/lib/util/ndjson"

/** Las etapas REALES del análisis (el servidor avisa en cuál va; ver `/api/offer` con `stream`). */
const STAGES = ["Leyendo y limpiando la oferta", "Separando requisitos y funciones", "Armando el resumen"] as const

type Result = { offer: Offer; text: string; dropped: string[]; cleaning: { removed: number; warning?: string }; card: OfferCard; /** cuándo se publicó (solo en lo guardado): sirve para el aviso de «oferta fantasma» */ postedAt?: string | null }
type Event = ({ t: "result" } & Result) | { t: "stage"; i: number } | { t: "error"; error: string }
type Phase = { k: "empty" } | { k: "working"; stage: number } | { k: "ready"; r: Result } | { k: "error"; message: string }
type Source = { url?: string; label?: string; /** empresa y lugar de la cabecera de la página */ company?: string; where?: string; /** destino directo del botón «Postularse» del sitio */ apply?: string }

const noop = () => () => {}

/**
 * La oferta que llega del favorito (o que se escribe a mano), de una sola vez: etapas con porcentaje mientras se lee y, al terminar, la oferta ya separada en secciones a la derecha
 * y lo que se hace con ella (postular, adaptar el CV, el CV ATS para esta oferta) a la izquierda, como en Indeed (1-dic-2026). Sustituye el paso de pegar y el de analizar. Analizar es barato
 * (reglas + IA local); GUARDAR en «Mis ofertas» solo ocurre con el ícono de guardar: cualquier página puede abrir un enlace con un fragmento armado.
 */
export function OfferImport() {
  const hydrated = useSyncExternalStore(noop, () => true, () => false)
  // El fragmento se lee al abrir (sin efectos) y se limpia en un efecto; con él, el análisis arranca solo.
  const [imported] = useState<ImportedOffer | null>(() => (typeof window === "undefined" ? null : decodeImportHash(window.location.hash)))
  const [phase, setPhase] = useState<Phase>(() => (imported ? { k: "working", stage: 0 } : { k: "empty" }))
  const [source, setSource] = useState<Source>(() => ({ url: imported?.url, label: imported?.source, company: imported?.company, where: imported?.where, apply: imported?.apply }))
  const abort = useRef<AbortController | null>(null)
  const started = useRef(false)

  const analyze = async (text: string, link: string | undefined, cleaned: boolean, isolated = false, page?: { company?: string; where?: string }) => {
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    try {
      const res = await fetch("/api/offer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, link, cleaned, isolated, stream: true }), signal: ctrl.signal })
      if (!(res.headers.get("content-type") ?? "").includes("ndjson")) {
        const j = await res.json().catch(() => ({}))
        setPhase({ k: "error", message: j.error ?? "No se pudo leer la oferta." })
        return
      }
      let done = false
      await readNdjson<Event>(res, (e) => {
        if (e.t === "stage") setPhase({ k: "working", stage: e.i })
        else if (e.t === "result") {
          done = true
          // Desde el favorito, la empresa y el lugar de la cabecera de la página mandan sobre lo que se deduzca del texto.
          setPhase({ k: "ready", r: page ? { ...e, offer: fixImportedIdentity(e.offer, e.text, page), card: { ...e.card, locationText: page.where ?? e.card.locationText } } : e })
        } else if (e.t === "error") {
          done = true
          setPhase({ k: "error", message: e.error })
        }
      })
      if (!done) setPhase({ k: "error", message: "Se cortó la lectura de la oferta. Inténtalo de nuevo." })
    } catch (e) {
      if ((e as Error).name !== "AbortError") setPhase({ k: "error", message: "No se pudo leer la oferta. Revisa tu conexión e inténtalo de nuevo." })
    }
  }

  useEffect(() => {
    if (!imported || started.current) return
    started.current = true
    captureImportedFromLocation()
    if (imported.v !== BOOKMARKLET_VERSION) toast.message("Tu favorito es de una versión anterior", { description: "Bórralo y arrástralo de nuevo desde «¿La oferta está en Indeed…?» para que también lea la empresa." })
    else if (imported.url?.includes("indeed.") && !imported.apply) toast.message("No encontré el enlace directo de postulación", { description: "El botón «Postular» abrirá la página de la oferta en Indeed." })
    // Si el favorito aisló el bloque (no cayó al respaldo de «la página» entera), no se gasta el modelo en limpiar.
    void analyze(imported.text, imported.url, false, imported.source !== "la página", { company: imported.company, where: imported.where })
    // Sin limpieza que cancele: en desarrollo React ejecuta el efecto, lo limpia y lo vuelve a ejecutar; cancelar aquí dejaba la lectura abortada y sin reintento (se quedaba en 97 %).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al abrir la pantalla
  }, [])

  if (!hydrated) return <div className="min-h-dvh" />
  const header = <OfferHeader />
  if (phase.k === "ready") return <Ready r={phase.r} source={source} />
  return (
    <OfferPage
      header={header}
      single
      right={
        phase.k === "working" ? (
          <Working stage={phase.stage} from={source.label} />
        ) : (
          <Manual
            error={phase.k === "error" ? phase.message : ""}
            onRun={(text, url, cleaned) => {
              setSource({ url })
              setPhase({ k: "working", stage: 0 })
              void analyze(text, url, cleaned)
            }}
          />
        )
      }
    />
  )
}

function Working({ stage, from }: { stage: number; from?: string }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-medium">Leyendo la oferta</h1>
        <p className="text-sm text-muted-foreground">{from ? `La traje desde ${from}. ` : ""}Todo se lee en tu equipo.</p>
      </div>
      <StagesTrace labels={STAGES} current={stage} />
    </div>
  )
}

/** Estado vacío: sin oferta traída del navegador. Pegar el texto o el enlace, y cómo instalar el favorito. */
function Manual({ error, onRun }: { error: string; onRun: (text: string, url: string | undefined, cleaned: boolean) => void }) {
  // «Pegar enlace de oferta» del buscador abre directamente la pestaña del enlace.
  const [tab, setTab] = useState<"text" | "url">(() => (new URLSearchParams(window.location.search).get("modo") === "enlace" ? "url" : "text"))
  const [text, setText] = useState("")
  const [url, setUrl] = useState("")
  const [fetching, setFetching] = useState(false)
  const [problem, setProblem] = useState("")
  const short = text.trim().length < OFFER_MIN_CHARS

  const fetchUrl = async () => {
    setFetching(true)
    setProblem("")
    try {
      const res = await fetch("/api/offer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? "No se pudo traer la oferta.")
      onRun(String(j.text), url.trim(), true)
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setFetching(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-medium">Trae una oferta</h1>
        <p className="text-sm text-muted-foreground">Pega el texto o trae el enlace. Todo se lee en tu equipo.</p>
      </div>
      {(error || problem) && (
        <p role="alert" className="text-sm whitespace-pre-line text-destructive">
          No pudimos continuar. {error || problem}
        </p>
      )}
      <Tabs value={tab} onValueChange={(v) => setTab(v as "text" | "url")}>
        <PillTabsList className="w-full">
          <PillTabsTrigger value="text">Pegar texto</PillTabsTrigger>
          <PillTabsTrigger value="url">Desde URL</PillTabsTrigger>
        </PillTabsList>
      </Tabs>
      {tab === "text" ? (
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="offer-text">Texto de la oferta</FieldLabel>
            <Textarea id="offer-text" rows={10} maxLength={OFFER_MAX_CHARS} value={text} placeholder="Pega aquí la oferta completa: requisitos, funciones y lo que se valora." onChange={(e) => setText(e.target.value)} />
            <FieldDescription>
              {text.trim().length} caracteres{short ? ` · mínimo ${OFFER_MIN_CHARS}` : ""}
            </FieldDescription>
          </Field>
          <Button className="self-start" disabled={short} onClick={() => onRun(text.trim(), undefined, false)}>
            Leer la oferta
          </Button>
        </FieldGroup>
      ) : (
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="offer-url">Enlace de la oferta</FieldLabel>
            <Input id="offer-url" type="url" inputMode="url" placeholder="https://empresa.com/empleos/123" value={url} onChange={(e) => setUrl(e.target.value)} />
            <FieldDescription>Algunos sitios (LinkedIn, Indeed) exigen iniciar sesión; en ese caso usa el favorito o pega el texto.</FieldDescription>
          </Field>
          <Button className="self-start" disabled={!url.trim() || fetching} onClick={fetchUrl}>
            {fetching && <Spinner aria-label="Cargando" data-icon="inline-start" />}
            {fetching ? "Trayendo la oferta…" : "Traer y leer"}
          </Button>
        </FieldGroup>
      )}
      <BookmarkletInstall />
    </div>
  )
}

/** La vista de una oferta ya guardada (se abre desde «Guardados»): la de una oferta leída, marcada como guardada. */
export function SavedOfferView({ r, url, onClose, userCountry }: { r: Result; url: string; /** dentro del panel del buscador (escritorio) */ onClose?: () => void; /** país de la persona, para el aviso «Antes de postular» */ userCountry?: string }) {
  return <Ready r={r} source={{ url }} alreadySaved onClose={onClose} userCountry={userCountry} />
}

function Ready({ r, source, alreadySaved = false, onClose, userCountry }: { r: Result; source: Source; alreadySaved?: boolean; onClose?: () => void; userCountry?: string }) {
  const profile = useSearchProfile()
  const profileCv = profile?.cv ?? null
  const { offer, card } = r
  const [fit, setFit] = useState<FitSummary | null>(null)
  const [saved, setSaved] = useState(alreadySaved)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!profileCv) return
    let alive = true
    fetch("/api/offer/fit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cv: profileCv, offer }) })
      .then(async (res) => {
        if (!res.ok || !alive) return
        const f = (await res.json()) as FitSummary
        if (typeof f.score === "number") setFit(f)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [profileCv, offer])

  // Las mismas reglas que el detalle del buscador (sin IA, sin ocultar nada): posible oferta fantasma y «Antes de postular» (país e idioma).
  const [openedAt] = useState(() => Date.now())
  const ghost = useMemo(() => {
    const t = r.postedAt ? Date.parse(r.postedAt) : NaN
    return assessGhost({ ageDays: Number.isFinite(t) ? Math.max(0, Math.floor((openedAt - t) / 86_400_000)) : null, closedCopies: 0, company: offer.company ?? null })
  }, [r.postedAt, offer.company, openedAt])
  const notices = useMemo(() => {
    const out: string[] = []
    if (card.regions) {
      const e = eligibility(userCountry, { regions: card.regions, country: card.country ?? null })
      if (!e.ok) out.push(e.message)
    }
    if (profileCv) for (const i of languageIssues(profileCv.languages, offer.languagesRequired ?? [], offer.language)) out.push(languageMessage(i))
    return out
  }, [card.regions, card.country, userCountry, profileCv, offer.languagesRequired, offer.language])

  const covered = useMemo(() => new Set([...(fit?.covered ?? []), ...(fit?.related ?? [])].map((x) => x.toLowerCase())), [fit])
  const facts = buildFacts({ offer, workMode: card.workMode ?? null, remoteScope: card.remoteScope ?? null, employmentType: card.employmentType ?? null, seniority: card.seniority ?? null, postedAt: null, salary: card.salary ?? null }, new Date(), { compact: true })
  const subtitle = [offer.company, card.locationText].filter(Boolean).join(" · ")
  const skills = card.skills.length ? card.skills : (offer.tools ?? [])
  const apply = card.apply
  const external = source.apply ?? apply?.url ?? source.url
  // Si la publicación trae un correo para postular (muy común en las de LinkedIn), el asistente de correo abre con asunto y cuerpo ya escritos.
  const mailTo = emailsOf(apply)
  const [mailOpen, setMailOpen] = useState(false)
  const sourceName = /linkedin\.com/i.test(source.url ?? "") ? "linkedin" : null

  const save = async () => {
    if (!source.url || saving || saved) return
    setSaving(true)
    const t = await trackOffer({ url: source.url, offer, text: r.text })
    setSaving(false)
    if (t.ok) {
      setSaved(true)
      toast.success(t.created ? "Guardada en «Mis ofertas»: vigilamos si sigue abierta" : "Ya la tenías guardada")
    } else toast.error(t.reason === "limit" ? "Llegaste al máximo de ofertas guardadas. Quita alguna en «Mis ofertas»." : "No se pudo guardar la oferta. Inténtalo de nuevo.")
  }

  const share = async () => {
    if (!source.url) return
    try {
      if (navigator.share) await navigator.share({ title: offer.title, url: source.url })
      else {
        await navigator.clipboard.writeText(source.url)
        toast.success("Enlace copiado")
      }
    } catch {
      /* la persona canceló */
    }
  }

  const adaptation = useOfferAdapt({ offer, offerText: offerToText(offer, { location: card.locationText, remoteScope: card.remoteScope }) })

  const adaptButton =
    profile && (
    <Button variant="outline" className="flex-1" disabled={adaptation.busy} onClick={() => void adaptation.run()}>
      Adaptar mi CV
    </Button>
  )
  const applyButtons = (short: boolean) => (
    <>
      {external && (
        <a href={external} target="_blank" rel="noopener noreferrer" className={buttonVariants({ className: "flex-1" })}>
          <span className="min-w-0 truncate">{short ? applyShort(apply) : applyCta(apply)}</span>
        </a>
      )}
      {mailTo.length > 0 && (
        <Button variant="secondary" className="flex-1" onClick={() => setMailOpen(true)}>
          {short ? "Por correo" : "Postular por correo"}
        </Button>
      )}
    </>
  )
  const actions = (
    <>
      {applyButtons(false)}
      {adaptButton}
    </>
  )
  const bar = onClose ? (
    <OfferActionBar saved={saved} onSave={source.url && !alreadySaved ? () => void save() : undefined} saveDisabled={saving}>
      {applyButtons(true)}
    </OfferActionBar>
  ) : (
    applyButtons(true)
  )

  return (
    <>
    <OfferPage
      embedded={!!onClose}
      header={onClose ? <OfferToolbar saved={saved} onSave={source.url ? () => void save() : undefined} saveDisabled={saving} onShare={source.url ? () => void share() : undefined} /> : <OfferHeader saved={saved} onSave={source.url ? () => void save() : undefined} saveDisabled={saving} onShare={source.url ? () => void share() : undefined} />}
      right={
        <>
          <div className={`flex flex-col gap-1 ${onClose ? "xl:hidden" : "md:hidden"}`}>
            <h1 className="text-lg font-medium">{offer.title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            {card.remoteScope && <p className="text-sm text-muted-foreground">{card.remoteScope}</p>}
          </div>
          <OfferFacts facts={facts} />
          <GhostNote ghost={ghost} />
          <section className="flex items-start gap-3" aria-label="Cómo se postula">
            <ApplyIcon method={apply?.method} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium">{applyLabel(apply)}</p>
              <p className="text-sm text-muted-foreground">{applyHint(apply)}</p>
            </div>
          </section>
          {notices.length > 0 && (
            <section className="flex flex-col gap-1.5" aria-label="Antes de postular">
              <h2 className="text-sm font-medium">Antes de postular</h2>
              <ul className="flex flex-col gap-1.5">
                {notices.map((n) => (
                  <li key={n} className="text-sm text-muted-foreground">
                    {n}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {fit && profileCv && (
            <section className="flex flex-col gap-1.5" aria-label="Encaje con tu CV">
              <h2 className="text-sm font-medium">Encaje con tu CV: {fit.score} %</h2>
              <p className="text-sm text-muted-foreground">{fit.missing && fit.missing.length > 0 ? `Tu CV no muestra: ${fit.missing.join(", ")}.` : "Tu CV cubre lo que pide."}</p>
              <p className="text-xs text-muted-foreground">Estimado con reglas, sin IA.</p>
            </section>
          )}
          <OfferSkills skills={skills} covered={profileCv ? covered : null} />
          <OfferList title="Qué harás" items={offer.responsibilities} />
          <OfferList title="Qué piden" items={offer.requirements} />
          <OfferList title="Se valora" items={offer.niceToHave} />
          <p className="text-xs text-muted-foreground">
            {r.cleaning.removed > 0 ? `Se quitaron ${r.cleaning.removed} líneas que no eran de la oferta. ` : ""}
            {r.dropped.length > 0 ? `Se descartaron ${r.dropped.length} datos que el modelo propuso y no estaban escritos en la oferta. ` : ""}
            {r.cleaning.warning ?? ""}
            {source.url && (
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
                Ver publicación original
              </a>
            )}
          </p>
          {onClose && source.url && (
            <Button variant="secondary" className="self-start xl:hidden" onClick={() => void share()}>
              <LinkIcon data-icon="inline-start" aria-hidden />
              Copiar enlace
            </Button>
          )}
        </>
      }
      left={
        <>
          <div className={`hidden flex-col gap-1 ${onClose ? "xl:flex" : "md:flex"}`}>
            <h1 className="text-lg font-medium">{offer.title}</h1>
            {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            {card.remoteScope && <p className="text-sm text-muted-foreground">{card.remoteScope}</p>}
          </div>
          <div className={`hidden gap-2 ${onClose ? "xl:flex" : "md:flex"}`}>{actions}</div>
          {profile && <div className={`flex ${onClose ? "xl:hidden" : "md:hidden"}`}>{adaptButton}</div>}
          {profile && (
            <>
              <CvChoice adapt={adaptation} />
              {!profile.validatedAt && <p className="text-xs text-muted-foreground">Tu CV aún no está validado: valídalo desde el inicio para que este CV use los datos que confirmaste.</p>}
              <AdaptPanel adapt={adaptation} />
            </>
          )}
          <OfferDescription paragraphs={card.description ?? []} />
          {!profile && <UploadCvPrompt />}
        </>
      }
      bar={bar}
    />
    <AdaptDrawer adapt={adaptation} offer={offer} />
    {mailTo.length > 0 && (
      <ApplyEmailPanel open={mailOpen} onOpenChange={setMailOpen} job={{ title: offer.title, company: offer.company, sourceName }} emails={mailTo} subject={apply?.subject} covered={fit?.covered ?? []} requirements={offer.requirements} asks={apply?.asks} offerLanguage={offer.language} />
    )}
    </>
  )
}
