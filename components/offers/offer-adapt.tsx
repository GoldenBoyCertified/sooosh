"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { SparklesIcon } from "@/components/icons"
import { toast } from "sonner"
import { DownloadButton } from "@/components/ats/download-button"
import { StagesTrace } from "@/components/ats/ats-stages"
import { CvFileCard, cvFileDetail } from "@/components/cv/cv-file-card"
import { FloatingDrawerContent } from "@/components/jobs/floating-drawer"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Drawer, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { saveBlob, tailorAtsClient, type TailoredAts } from "@/lib/ats/client"
import { ATS_FORMAT_OPTIONS, type AtsFormat } from "@/lib/ats/files"
import { useAtsDesign } from "@/lib/ats/design-store"
import { isLocalCurrent } from "@/lib/ats/local-version"
import { saveAtsEntry } from "@/lib/ats/save-entry"
import type { JudgedCriterion } from "@/lib/analysis/fit"
import type { FitSummary } from "@/lib/jobs/fit-summary"
import { clearSearchProfile, useSearchProfile } from "@/lib/profile/search-profile"
import { clearCv } from "@/app/cuenta/actions"
import { CONFIRMED_CATEGORY, diffAdapted } from "@/lib/offer/adapt-diff"
import { applyBulletEdits, weakBullets } from "@/lib/offer/figure-candidates"
import { verbFixes } from "@/lib/offer/verb-fixes"
import type { CV } from "@/lib/schemas/cv"
import type { Offer } from "@/lib/schemas/offer"

/** Las etapas REALES de adaptar el CV (el servidor avisa en cuál va; `/api/ats` con `stream`). */
export const ADAPT_STAGES = ["Ordenando tu CV según la oferta", "Probando versiones del resumen con IA local", "Armando y verificando los archivos"] as const

export type CvChoiceId = "original" | "ats"
type Phase =
  | { k: "idle" }
  | { k: "working"; stage: number }
  | { k: "done"; r: TailoredAts; /** la persona ya decidió qué resumen usar (o no había uno nuevo) */ confirmed: boolean; /** habilidades que la persona confirmó que SÍ tiene y se agregaron a este CV adaptado */ added: string[]; /** logros que la persona reescribió con su cifra real (original → nuevo) */ edits: { from: string; to: string }[]; before?: FitSummary; after?: FitSummary }
  | { k: "error"; message: string }
type DonePhase = Extract<Phase, { k: "done" }>
type RunOpts = { keepMine?: boolean; /** habilidades confirmadas por la persona (se suman a las ya agregadas) */ addSkills?: string[]; /** logros reescritos con su cifra real (se suman a los ya hechos) */ edits?: { from: string; to: string }[] }


async function fitOf(cv: CV, offer: Offer): Promise<FitSummary | undefined> {
  try {
    const res = await fetch("/api/offer/fit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cv, offer }) })
    return res.ok ? ((await res.json()) as FitSummary) : undefined
  } catch {
    return undefined
  }
}

/**
 * Adaptar el CV a la oferta SIN salir de la página (1-dic-2026): el motor es el de «CV ATS para esta oferta» (reordena sin inventar y, con IA local, propone un resumen que se verifica contra el CV),
 * con etapas reales y porcentaje. La persona elige con qué CV: el que subió o, si ya lo optimizó para ATS, la versión optimizada (que además usa la lectura a fondo del CV).
 */
export function useOfferAdapt({ offer, offerText }: { offer: Offer; offerText: string }) {
  const profile = useSearchProfile()
  const design = useAtsDesign()
  const optimized = !!profile && isLocalCurrent(profile.atsVersion, profile.cv, design) ? profile.atsVersion! : null
  const [picked, setPicked] = useState<CvChoiceId | null>(null)
  // Con una versión optimizada, es la que se propone; sin ella, solo está el CV subido.
  const choice: CvChoiceId = picked === "original" || !optimized ? "original" : "ats"
  const [phase, setPhase] = useState<Phase>({ k: "idle" })
  const [open, setOpen] = useState(false)
  const abort = useRef<AbortController | null>(null)

  const save = useCallback(
    (r: TailoredAts) => {
      if (profile) saveAtsEntry({ offer, offerText, originalCv: profile.cv, tailored: r })
    },
    [profile, offer, offerText],
  )

  // El último resultado se conserva mientras se vuelve a calcular (p. ej. al confirmar habilidades), para que el panel lateral no desaparezca.
  const [last, setLast] = useState<DonePhase | null>(null)

  const run = useCallback(
    async (arg: boolean | RunOpts = false) => {
      if (!profile) return
      const opts: RunOpts = typeof arg === "boolean" ? { keepMine: arg } : arg
      const prev = last
      const added = [...new Set([...(prev?.added ?? []), ...(opts.addSkills ?? [])])]
      const edits = [...(prev?.edits ?? []).filter((e) => !opts.edits?.some((n) => n.from === e.from)), ...(opts.edits ?? [])]
      const refine = !!opts.addSkills?.length || !!opts.edits?.length
      abort.current?.abort()
      const ctl = new AbortController()
      abort.current = ctl
      setPhase({ k: "working", stage: 0 })
      if (!refine) {
        setOpen(false)
        setLast(null)
      }
      try {
        const useExtras = choice === "ats"
        let input: CV = applyBulletEdits(profile.cv, edits)
        // Al agregar habilidades confirmadas se parte del CV con ellas; si la persona ya decidió su resumen, se conserva tal cual (no se vuelve a pedir uno a la IA).
        const keepSummary = refine && !!prev?.confirmed
        if (keepSummary) input = { ...input, summary: prev.r.cv.summary }
        const have = new Set(input.skills.flatMap((g) => g.items).map((x) => x.toLowerCase()))
        const extra = added.filter((x) => !have.has(x.toLowerCase()))
        if (extra.length) input = { ...input, skills: [...input.skills, { category: CONFIRMED_CATEGORY, items: extra }] }
        const r = await tailorAtsClient(input, offer, useExtras ? profile.sourceText : undefined, useExtras ? profile.extras : undefined, ctl.signal, {
          adaptSummary: !opts.keepMine && !keepSummary,
          onStage: (i) => !ctl.signal.aborted && setPhase({ k: "working", stage: i }),
        })
        if (ctl.signal.aborted) return
        // Si la IA propuso un resumen nuevo, no se guarda nada hasta que la persona elija cuál usar.
        const needsChoice = r.summary.adapted && !!r.summary.text && !keepSummary
        const done: DonePhase = { k: "done", r, confirmed: !needsChoice, added, edits }
        setPhase(done)
        setLast(done)
        if (!needsChoice) save(r)
        const [before, after] = await Promise.all([fitOf(profile.cv, offer), fitOf(r.cv, offer)])
        if (!ctl.signal.aborted) {
          setPhase((p) => (p.k === "done" && p.r === r ? { ...p, before, after } : p))
          setLast((p) => (p && p.r === r ? { ...p, before, after } : p))
        }
      } catch (e) {
        if (!ctl.signal.aborted) setPhase({ k: "error", message: (e as Error).message })
      }
    },
    [profile, offer, choice, save, last],
  )

  const useProposed = () => {
    if (phase.k !== "done") return
    const next = { ...phase, confirmed: true }
    setPhase(next)
    setLast(next)
    save(phase.r)
  }

  useEffect(() => () => abort.current?.abort(), [])
  return { profile, optimized, choice, setChoice: setPicked, phase, last, run, useProposed, open, setOpen, busy: phase.k === "working" }
}
export type OfferAdapt = ReturnType<typeof useOfferAdapt>

/** Con qué CV se adapta la oferta: el subido y, si existe, el optimizado para ATS, cada uno con su botón de opción (misma tarjeta del CV). Sin versión optimizada solo está el subido, ya elegido. */
export function CvChoice({ adapt }: { adapt: OfferAdapt }) {
  const { profile, optimized, choice, setChoice, busy } = adapt
  if (!profile) return null
  const remove = () => {
    if (profile.fileId && (profile.file?.size ?? 0) > 0) fetch(`/api/upload?id=${encodeURIComponent(profile.fileId)}`, { method: "DELETE" }).catch(() => {})
    clearSearchProfile()
    // También en la cuenta: el detalle del buscador no monta la sincronización del CV, y sin esto el CV volvería solo al recargar.
    void clearCv().catch(() => {})
  }
  return (
    <RadioGroup value={choice} onValueChange={(v) => setChoice(v as CvChoiceId)} aria-label="CV con el que adaptar esta oferta" disabled={busy}>
      <div className="min-w-0 cursor-pointer" onClick={() => !busy && setChoice("original")}>
        <CvFileCard
          leading={<RadioGroupItem value="original" aria-label="Adaptar con el CV que subí" />}
          file={{ name: profile.file?.name ?? "Mi CV", detail: cvFileDetail(profile.file, profile.file?.readMs), ats: null }}
          onChange={remove}
        />
      </div>
      {optimized && (
        <div className="min-w-0 cursor-pointer" onClick={() => !busy && setChoice("ats")}>
          <CvFileCard
            readOnly
            leading={<RadioGroupItem value="ats" aria-label="Adaptar con el CV optimizado para ATS" />}
            file={{ name: optimized.pdf.name, detail: `PDF · ${optimized.pages} ${optimized.pages === 1 ? "página" : "páginas"} · optimizado para ATS`, ats: null }}
            onChange={() => {}}
            badge={<Badge variant="secondary">Optimizado · {optimized.view.percent} %</Badge>}
          />
        </div>
      )}
    </RadioGroup>
  )
}

/** Debajo del CV: las etapas con su porcentaje mientras se adapta y, al terminar, el enlace «Detalle del análisis». */
export function AdaptPanel({ adapt }: { adapt: OfferAdapt }) {
  const { phase } = adapt
  const el = useRef<HTMLDivElement>(null)
  const started = phase.k === "working"
  // Al empezar a adaptar (sobre todo en el móvil, donde esta columna queda abajo) se lleva a la vista el avance.
  useEffect(() => {
    if (started) el.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  }, [started])
  return (
    <div ref={el} className="flex flex-col gap-3 empty:hidden">
      {phase.k === "working" && (
        <section aria-labelledby="adapt-title" className="flex flex-col gap-3 rounded-2xl bg-muted p-4">
          <h2 id="adapt-title" className="text-sm font-medium">
            Adaptando tu CV a esta oferta
          </h2>
          <StagesTrace labels={ADAPT_STAGES} current={phase.stage} slow={(i) => i === 1} />
        </section>
      )}
      {phase.k === "error" && (
        <section className="flex flex-col gap-3 rounded-2xl bg-muted p-4">
          <p role="alert" className="text-sm text-destructive">
            {phase.message}
          </p>
          <Button className="self-start" variant="outline" onClick={() => void adapt.run()}>
            Intentar de nuevo
          </Button>
        </section>
      )}
      {phase.k === "done" && (
        <section aria-labelledby="adapt-done-title" className="flex flex-col gap-2 rounded-2xl bg-muted p-4">
          <h2 id="adapt-done-title" className="text-sm font-medium">
            Tu CV está adaptado
          </h2>
          <p className="text-sm text-muted-foreground">
            {phase.before && phase.after && typeof phase.before.score === "number" && typeof phase.after.score === "number" ? `Encaje con la oferta: ${phase.before.score} % → ${phase.after.score} %. ` : ""}
            {phase.confirmed ? "Ya puedes descargarlo." : "Confirma el resumen propuesto para descargarlo."}
          </p>
          <Button variant="link" className="self-start px-0" onClick={() => adapt.setOpen(true)}>
            Detalle del análisis
          </Button>
        </section>
      )}
    </div>
  )
}

const VERDICT: Record<JudgedCriterion["verdict"], string> = { cumple: "Cumple", parcial: "Parcial", "no-cumple": "No cumple" }

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </section>
  )
}

/** Etiquetas cortas; lo que es una frase entera (un requisito completo de la oferta) va como lista, nunca como etiqueta: una etiqueta larga se saldría del panel. */
const MAX_CHIP = 32
const Chips = ({ items, variant = "secondary" }: { items: string[]; variant?: "secondary" | "outline" }) => {
  const short = items.filter((x) => x.length <= MAX_CHIP)
  const long = items.filter((x) => x.length > MAX_CHIP)
  return (
    <>
      {short.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {short.map((x) => (
            <li key={x} className="max-w-full">
              <Badge variant={variant} className="max-w-full">
                <span className="truncate">{x}</span>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {long.length > 0 && (
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
          {long.map((x) => (
            <li key={x} className="break-words">
              {x}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Un logro sin cifra: la persona escribe el dato real que sí tiene y la IA reescribe SU logro con él (nunca inventa cifras). Lo propuesto solo entra si ella lo acepta. */
function FigureRow({ bullet, where, disabled, onUse }: { bullet: string; where: string; disabled: boolean; onUse: (to: string) => void }) {
  const [datum, setDatum] = useState("")
  const [state, setState] = useState<{ k: "idle" } | { k: "loading" } | { k: "proposal"; text: string } | { k: "error"; message: string }>({ k: "idle" })
  const ask = async () => {
    setState({ k: "loading" })
    try {
      const res = await fetch("/api/bullet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bullet, datum, context: where }) })
      const j = (await res.json().catch(() => ({}))) as { text?: string | null; reason?: string; error?: string }
      if (!res.ok) throw new Error(j.error ?? "No se pudo reescribir el logro.")
      if (j.text) setState({ k: "proposal", text: j.text })
      else
        setState({
          k: "error",
          message: j.reason === "sin-dato" ? "Escribe un dato con al menos una cifra." : j.reason === "ia-no-disponible" ? "La IA local no está disponible ahora." : "No pudimos integrar tu dato sin agregar nada que no dijiste. Reescríbelo con otras palabras.",
        })
    } catch (e) {
      setState({ k: "error", message: (e as Error).message })
    }
  }
  return (
    <li className="flex flex-col gap-2">
      <p className="text-sm">{bullet}</p>
      <p className="text-xs text-muted-foreground">{where}</p>
      {state.k === "proposal" ? (
        <>
          <p className="rounded-xl bg-muted p-3 text-sm">{state.text}</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={disabled} onClick={() => onUse(state.text)}>
              Usar este logro
            </Button>
            <Button variant="outline" onClick={() => setState({ k: "idle" })}>
              Descartar
            </Button>
          </div>
        </>
      ) : (
        <>
          <Input value={datum} onChange={(e) => setDatum(e.target.value)} placeholder="Tu cifra real (ej.: bajó 30 % el abandono)" aria-label={`Tu cifra real para: ${bullet}`} disabled={state.k === "loading"} />
          {state.k === "error" && (
            <p role="alert" className="text-xs text-destructive">
              {state.message}
            </p>
          )}
          <Button variant="outline" className="self-start" disabled={!/\d/.test(datum) || state.k === "loading"} onClick={() => void ask()}>
            {state.k === "loading" && <Spinner data-icon="inline-start" />}
            {state.k === "loading" ? "Reescribiendo…" : "Reescribir con mi cifra"}
          </Button>
        </>
      )}
    </li>
  )
}

/** Todo lo que sabemos del CV adaptado, en un panel lateral: encaje antes y después, qué cambió, formato ATS, lectura con IA (opcional) y la descarga. */
export function AdaptDrawer({ adapt, offer }: { adapt: OfferAdapt; offer: Offer }) {
  const { phase, last, profile } = adapt
  const [format, setFormat] = useState<AtsFormat>("pdf")
  const [picked, setPicked] = useState<string[]>([])
  const [judged, setJudged] = useState<{ state: "idle" | "loading" | "error" | "ok"; items?: JudgedCriterion[]; message?: string }>({ state: "idle" })
  if (!last || !profile) {
    return <Drawer open={false} onOpenChange={adapt.setOpen} swipeDirection="right" />
  }
  const updating = phase.k === "working"
  const { r, confirmed, before, after, added, edits } = last
  const weak = weakBullets(profile.cv, { skip: new Set(edits.map((e) => e.from)) })
  const verbs = verbFixes(profile.cv, { skip: new Set(edits.map((e) => e.from)) })
  // Lo que la oferta pide (de la taxonomía) y el CV aún no muestra: la persona decide qué SÍ ha hecho.
  const options = (after?.confirmable ?? []).filter((x) => !added.some((a) => a.toLowerCase() === x.toLowerCase()))
  const diff = diffAdapted(profile.cv, r.cv)
  // Un resumen nuevo que BAJA el encaje no ayuda: se avisa y se recomienda dejar el de la persona.
  const worse = !confirmed && !!before && !!after && typeof before.score === "number" && typeof after.score === "number" && after.score < before.score
  const file = format === "pdf" ? r.pdf : r.docx
  const label = ATS_FORMAT_OPTIONS.find((o) => o.value === format)?.label ?? "PDF"

  const judge = async () => {
    setJudged({ state: "loading" })
    try {
      const res = await fetch("/api/judge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cv: r.cv, offer }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error ?? "No se pudo evaluar con el modelo.")
      setJudged({ state: "ok", items: j.judged as JudgedCriterion[] })
    } catch (e) {
      setJudged({ state: "error", message: (e as Error).message })
    }
  }

  return (
    <Drawer open={adapt.open} onOpenChange={adapt.setOpen} swipeDirection="right">
      <FloatingDrawerContent>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-4">
            <DrawerHeader className="flex flex-col gap-1 p-0 pt-4">
              <DrawerTitle>Detalle del análisis</DrawerTitle>
              <DrawerDescription>Lo que sabemos de tu CV frente a «{offer.title}» y lo que cambiamos. Solo se reordenó lo que ya decía tu CV.</DrawerDescription>
            </DrawerHeader>

            <Section title="Encaje con la oferta">
              {before && after && typeof before.score === "number" && typeof after.score === "number" ? (
                <p className="text-sm">
                  {before.score} % antes · <span className="font-medium">{after.score} % ahora</span>
                </p>
              ) : (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner /> Calculando el encaje
                </p>
              )}
              {after?.covered && after.covered.length > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">Lo que tu CV ya cubre</p>
                  <Chips items={after.covered.slice(0, 14)} />
                </>
              )}
              {after?.related && after.related.length > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">Relacionado con lo que pide</p>
                  <Chips items={after.related.slice(0, 10)} variant="outline" />
                </>
              )}
              {after?.missing && after.missing.length > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">Lo que aún no muestra. No lo agregamos: no está en tu CV.</p>
                  <Chips items={after.missing} variant="outline" />
                </>
              )}
            </Section>
            <Separator />

            {(options.length > 0 || added.length > 0) && (
              <>
                <Section title="Confirma lo que sí has hecho">
                  {options.length > 0 && (
                    <>
                      <p className="text-xs text-muted-foreground">La oferta pide esto y tu CV no lo muestra. Marca solo lo que realmente has hecho: se suma a tus habilidades en este CV adaptado. No escribimos logros por ti.</p>
                      <ul className="flex flex-col gap-2">
                        {options.map((x) => (
                          <li key={x}>
                            <label className="flex min-h-11 items-center gap-3 text-sm">
                              <Checkbox checked={picked.includes(x)} disabled={updating} onCheckedChange={(v) => setPicked((p) => (v ? [...p, x] : p.filter((y) => y !== x)))} />
                              <span className="min-w-0 break-words">Sí he trabajado con {x}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                      <Button
                        className="self-start"
                        disabled={picked.length === 0 || updating}
                        onClick={() => {
                          const items = picked
                          setPicked([])
                          void adapt.run({ addSkills: items })
                        }}
                      >
                        {updating && <Spinner data-icon="inline-start" />}
                        {updating ? "Actualizando tu CV…" : "Agregar a mi CV adaptado"}
                      </Button>
                    </>
                  )}
                  {added.length > 0 && (
                    <>
                      <p className="text-xs text-muted-foreground">Agregado por ti en este CV adaptado</p>
                      <Chips items={added} />
                    </>
                  )}
                </Section>
                <Separator />
              </>
            )}

            {verbs.length >= 3 && (
              <>
                <Section title="Empieza tus logros con un verbo">
                  <p className="text-xs text-muted-foreground">
                    {verbs.length} de tus logros empiezan como una tarea o un sustantivo. Quien lee un CV espera un verbo de acción. Solo antepondríamos un verbo a tu texto, sin cambiar nada más:
                  </p>
                  <ul className="flex flex-col gap-2 text-sm">
                    {verbs.slice(0, 3).map((v) => (
                      <li key={v.from} className="flex flex-col gap-0.5 break-words">
                        <span className="text-muted-foreground line-through">{v.from}</span>
                        <span>{v.to}</span>
                      </li>
                    ))}
                  </ul>
                  <Button className="self-start" variant="outline" disabled={updating} onClick={() => void adapt.run({ edits: verbs.map((v) => ({ from: v.from, to: v.to })) })}>
                    {updating && <Spinner data-icon="inline-start" />}
                    {updating ? "Actualizando tu CV…" : `Aplicar a los ${verbs.length} logros`}
                  </Button>
                </Section>
                <Separator />
              </>
            )}

            {(weak.length > 0 || edits.length > 0) && (
              <>
                <Section title="Haz tus logros más sólidos">
                  {weak.length > 0 && (
                    <>
                      <p className="text-xs text-muted-foreground">Estos logros no tienen ninguna cifra. Si tienes el dato real (usuarios, porcentaje, tiempo, personas), escríbelo y la IA reescribe tu logro con él. No inventa cifras: tú revisas y decides.</p>
                      <ul className="flex flex-col gap-6">
                        {weak.map((w) => (
                          <FigureRow key={w.text} bullet={w.text} where={w.where} disabled={updating} onUse={(to) => void adapt.run({ edits: [{ from: w.text, to }] })} />
                        ))}
                      </ul>
                    </>
                  )}
                  {edits.length > 0 && (
                    <>
                      <p className="text-xs text-muted-foreground">Logros que cambiaste tú</p>
                      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-muted-foreground">
                        {edits.map((e) => (
                          <li key={e.from} className="break-words">
                            {e.to}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </Section>
                <Separator />
              </>
            )}

            <Section title="Qué cambiamos en tu CV">
              {diff.summary.changed ? (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">Tu resumen</p>
                  <p className="text-sm text-muted-foreground">{diff.summary.before || "Tu CV no traía resumen."}</p>
                  <p className="text-xs text-muted-foreground">Resumen propuesto para esta oferta</p>
                  {r.summary.tried && r.summary.baseline !== undefined && typeof r.summary.score === "number" && (
                    <p className="text-xs text-muted-foreground">
                      Probamos {r.summary.tried.length} {r.summary.tried.length === 1 ? "versión" : "versiones"} y esta es la mejor: sube el encaje de {r.summary.baseline} % a {r.summary.score} %.
                    </p>
                  )}
                  <p className="text-sm">{diff.summary.after}</p>
                  {worse && <p className="text-sm text-destructive">Este resumen baja el encaje ({before?.score} % → {after?.score} %): te recomendamos dejar el tuyo.</p>}
                  <p className="text-xs text-muted-foreground">{r.summary.hits.length ? `Menciona lo que pide la oferta: ${r.summary.hits.join(", ")}. ` : ""}Lo escribió la IA local solo con datos de tu CV; léelo y confirma que todo es cierto.</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {r.summary.reason === "no-mejora" && r.summary.tried?.length
                    ? `Probamos ${r.summary.tried.length} ${r.summary.tried.length === 1 ? "versión" : "versiones"} del resumen con IA y ninguna mejoró el encaje de tu CV (${r.summary.baseline} %): dejamos el tuyo.`
                    : r.summary.reason
                      ? "No se pudo adaptar el resumen sin inventar datos: dejamos el tuyo."
                      : "Tu resumen se queda como está."}
                </p>
              )}
              {diff.skillsUp.length > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">Habilidades que ahora van primero</p>
                  <Chips items={diff.skillsUp} />
                </>
              )}
              {diff.bulletsUp.length > 0 && (
                <>
                  <p className="text-xs text-muted-foreground">Logros que subieron en su experiencia</p>
                  <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-muted-foreground">
                    {diff.bulletsUp.map((b) => (
                      <li key={`${b.company}-${b.text}`}>
                        <span className="text-foreground">{b.role} · {b.company}:</span> {b.text}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {!diff.summary.changed && diff.skillsUp.length === 0 && diff.bulletsUp.length === 0 && <p className="text-sm text-muted-foreground">Tu CV ya presentaba primero lo que pide la oferta.</p>}
              <p className="text-xs text-muted-foreground">No agregamos, quitamos ni reescribimos nada más.</p>
            </Section>
            <Separator />

            <Section title="Formato ATS">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={r.meets90 ? "default" : "outline"}>Formato ATS · {r.percent} %</Badge>
                <span className="text-xs text-muted-foreground">
                  {r.pages} {r.pages === 1 ? "página" : "páginas"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{r.meets90 ? "Cumple la meta de 90 % de formato ATS." : `No llega a la meta de 90 %: ${r.labelText.toLowerCase()}.`}</p>
              {r.layout && r.layout.target !== "auto" && (
                <p className="text-xs text-muted-foreground">
                  {r.layout.fitted
                    ? r.layout.compacted
                      ? `Compactamos el diseño (siempre dentro de lo que aceptan los ATS) para que cupiera en ${r.layout.target === "one" ? "una hoja" : "dos hojas"}.`
                      : `Cabe en ${r.layout.target === "one" ? "una hoja" : "dos hojas"} con tu diseño.`
                    : `No cabe en ${r.layout.target === "one" ? "una hoja" : "dos hojas"} ni con el diseño más compacto permitido: quedó en ${r.layout.pages}. Puedes dejar fuera logros antiguos de tu CV o pedir «las hojas que haga falta» en Ajustes.`}
                </p>
              )}
            </Section>
            <Separator />

            <Section title="Lectura con IA (opcional)">
              <p className="text-xs text-muted-foreground">La IA local evalúa el resumen, la estructura de los logros y las habilidades transversales del CV adaptado.</p>
              {judged.state === "idle" && (
                <Button variant="outline" className="self-start" onClick={() => void judge()}>
                  <SparklesIcon data-icon="inline-start" />
                  Evaluar con IA
                </Button>
              )}
              {judged.state === "loading" && (
                <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner /> Evaluando con el modelo local
                </p>
              )}
              {judged.state === "error" && <p role="alert" className="text-sm text-destructive">{judged.message}</p>}
              {judged.state === "ok" && (
                <ul className="flex flex-col gap-2">
                  {(judged.items ?? []).map((c) => (
                    <li key={c.criterion} className="flex flex-col gap-0.5 text-sm">
                      <span className="font-medium">
                        {c.criterion} · <span className="text-muted-foreground">{VERDICT[c.verdict]}</span>
                      </span>
                      {c.note && <span className="text-muted-foreground">{c.note}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
          <DrawerFooter className="flex flex-col gap-2 border-t border-border/40 p-4">
            {confirmed ? (
              <div className="flex flex-wrap items-center gap-2">
                <DownloadButton format={format} label={label} downloading={updating} onFormatChange={setFormat} onDownload={() => saveBlob(file.blob, file.name)} />
                <Button variant="outline" onClick={() => adapt.setOpen(false)}>
                  Cerrar
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant={worse ? "outline" : "default"} onClick={adapt.useProposed}>
                  Usar este resumen
                </Button>
                <Button
                  variant={worse ? "default" : "outline"}
                  onClick={() => {
                    adapt.setOpen(false)
                    toast.message("Dejamos tu resumen")
                    void adapt.run(true)
                  }}
                >
                  Dejar el mío
                </Button>
              </div>
            )}
          </DrawerFooter>
        </div>
      </FloatingDrawerContent>
    </Drawer>
  )
}
