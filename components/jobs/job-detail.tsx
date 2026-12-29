"use client"

import { LinkIcon } from "@/components/icons"
import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { OfferFacts, OfferList, OfferSkills } from "@/components/offers/offer-summary"
import { OfferDescription, OfferHeader, OfferPage, OfferToolbar } from "@/components/offers/offer-page"
import { AdaptDrawer, AdaptPanel, CvChoice, useOfferAdapt } from "@/components/offers/offer-adapt"
import { UploadCvPrompt } from "@/components/offers/upload-cv-prompt"
import { ApplyIcon } from "@/components/jobs/apply-icon"
import { CuratedBadge } from "@/components/magic/curated-badge"
import { GhostNote } from "@/components/jobs/ghost-note"
import { NewBadge } from "@/components/jobs/new-badge"
import { Rise } from "@/components/motion/rise"
import { PrivacyLink } from "@/components/privacy/privacy-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { ApplyEmailPanel } from "@/components/jobs/apply-email-panel"
import type { ApplyChannel } from "@/lib/jobs/apply"
import { applyChannels, applyCta, applyHint, applyLabel, applyShort, channelHref, emailsOf } from "@/lib/jobs/apply"
import { OfferActionBar } from "@/components/offers/offer-action-bar"
import { buildFacts, companyLine, curatedDates } from "@/lib/jobs/facts"
import { eligibility, languageIssues, languageMessage } from "@/lib/jobs/gates"
import { offerToText } from "@/lib/jobs/prefill"
import { track } from "@/lib/events/consent"
import { unsaveJobOffer } from "@/app/mis-ofertas/actions"
import { dismissJob, useMarks } from "@/lib/profile/job-marks"
import { saveAction } from "@/lib/profile/job-actions"
import type { JobCard } from "@/lib/jobs/search"
import { useSearchProfile } from "@/lib/profile/search-profile"

type Fit = { score: number; covered: string[]; related: string[]; missing: string[] }

/**
 * Detalle de una oferta DENTRO de Sooosh: un resumen concreto con los datos que tenemos (nada de «No indica»), cómo se postula, cuánto
 * encaja el CV y, siempre a la vista, el botón de postular y el de adaptar el CV.
 */
export function JobDetail({ job, userCountry, onClose, hideSave = false }: { job: JobCard; /** en «Guardados» la barra no lleva guardar */ hideSave?: boolean; /** país de la cuenta (para avisar si la oferta es de otra región) */ userCountry?: string; /** con esto el detalle va dentro del panel del buscador (escritorio) */ onClose?: () => void }) {
  const router = useRouter()
  const marks = useMarks()
  const isSaved = marks.saved.includes(job.id)
  const [fit, setFit] = useState<Fit | null>(null)
  const [mailOpen, setMailOpen] = useState(false)
  const facts = buildFacts(job, new Date(), { compact: true })
  const o = job.offer
  const subtitle = [companyLine(job), job.locationText].filter(Boolean).join(" · ")

  // Con el perfil de búsqueda de la persona se calcula el encaje de esta oferta (reglas, sin IA).
  const profile = useSearchProfile()
  const profileCv = profile?.cv ?? null
  useEffect(() => {
    if (!profileCv) return
    let alive = true
    fetch(`/api/jobs/${job.id}/fit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cv: profileCv }) })
      .then(async (r) => {
        if (!r.ok || !alive) return
        const f = await r.json()
        if (typeof f.score === "number") setFit(f)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [job.id, profileCv])

  // «Antes de postular»: avisos con reglas (idioma exigido y país), sin ocultar nada ni tocar el puntaje.
  const notices = useMemo(() => {
    const out: string[] = []
    const e = eligibility(userCountry, job)
    if (!e.ok) out.push(e.message)
    if (profileCv) for (const i of languageIssues(profileCv.languages, job.offer.languagesRequired ?? [], job.language)) out.push(languageMessage(i))
    return out
  }, [job, userCountry, profileCv])

  const covered = new Set([...(fit?.covered ?? []), ...(fit?.related ?? [])].map((x) => x.toLowerCase()))
  const apply = job.apply
  const isMail = apply?.method === "correo"
  const external = apply?.url ?? (job.sourceUrl.startsWith("http") ? job.sourceUrl : undefined)
  const others = applyChannels(apply).slice(1)
  const mailTo = emailsOf(apply)
  const openMail = () => {
    track("apply_click", { jobId: job.id, method: "correo" })
    setMailOpen(true)
  }

  const save = () => void saveAction(job.id)

  const notInterested = () => {
    dismissJob(job.id)
    void unsaveJobOffer(job.id)
    track("dismiss", { jobId: job.id })
    toast.success("Listo: no te la mostraremos más")
    if (onClose) onClose()
    else router.push("/ofertas")
  }

  const adaptation = useOfferAdapt({ offer: job.offer, offerText: offerToText(job.offer, { location: job.locationText, remoteScope: job.remoteScope }) })

  const share = async () => {
    const url = onClose ? `${window.location.origin}/ofertas/${job.id}` : window.location.href
    try {
      if (navigator.share) await navigator.share({ title: job.title, url })
      else {
        await navigator.clipboard.writeText(url)
        toast.success("Enlace copiado")
      }
    } catch {
      /* la persona canceló */
    }
  }

  // Las acciones de la oferta, con el texto largo (columna izquierda del escritorio) o corto (barra fija del móvil).
  const adaptButton =
    profile && (
    <Button variant="outline" className="flex-1" disabled={adaptation.busy} onClick={() => void adaptation.run()}>
      Adaptar mi CV
    </Button>
  )
  const applyButtons = (short: boolean) => {
    const label = (c?: ApplyChannel | null) => (short ? applyShort(c) : applyCta(c))
    const mailChannel = applyChannels(apply).find((c) => c.method === "correo")
    return (
      <>
        {isMail && mailTo.length > 0 ? (
          <Button className="flex-1" onClick={openMail}>
            {label(apply)}
          </Button>
        ) : (
          external && (
            <a href={external} onClick={() => track("apply_click", { jobId: job.id, method: apply?.method ?? "desconocido" })} {...(isMail ? {} : { target: "_blank", rel: "noopener noreferrer" })} className={buttonVariants({ className: "flex-1" })}>
              <span className="min-w-0 truncate">{label(apply)}</span>
            </a>
          )
        )}
        {!isMail && mailTo.length > 0 && mailChannel && (
          <Button variant="secondary" className="flex-1" onClick={openMail}>
            {short ? "Por correo" : "Postular por correo"}
          </Button>
        )}
      </>
    )
  }
  const actions = (
    <>
      {applyButtons(false)}
      {adaptButton}
    </>
  )
  const bar = onClose ? (
    <OfferActionBar saved={isSaved} onSave={hideSave ? undefined : save}>
      {applyButtons(true)}
    </OfferActionBar>
  ) : (
    applyButtons(true)
  )

  return (
    <>
      <OfferPage
        embedded={!!onClose}
        header={onClose ? <OfferToolbar saved={isSaved} onSave={save} onShare={() => void share()} /> : <OfferHeader backHref="/ofertas" saved={isSaved} onSave={save} onShare={() => void share()} />}
        right={
          <>
        <Rise className={`flex flex-col items-start gap-1 ${onClose ? "xl:hidden" : "md:hidden"}`}>
          {(job.isNew || job.origin === "manual") && (
            <div className="flex flex-wrap items-center gap-2">
              {job.origin === "manual" && <CuratedBadge />}
              {job.isNew && <NewBadge />}
            </div>
          )}
          <h1 className="text-lg font-medium">{job.title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          {job.remoteScope && <p className="text-sm text-muted-foreground">{job.remoteScope}</p>}
          {job.origin === "manual" && (
            <p className="text-xs text-muted-foreground">{curatedDates(job)}</p>
          )}
        </Rise>

        <Rise step={1} className="flex flex-col gap-6">
          <OfferFacts facts={facts} />
          <GhostNote ghost={job.ghost} />

          <section className="flex items-start gap-3" aria-label="Cómo se postula">
            <ApplyIcon method={apply?.method} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-medium">{applyLabel(apply)}</p>
              <p className="text-sm text-muted-foreground">{applyHint(apply)}</p>
              {others.length > 0 && (
                <div className="mt-2 flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">También puedes postular así:</p>
                  <ul className="flex flex-wrap gap-2">
                    {others.map((c) => (
                      <li key={`${c.method}-${c.email ?? c.url}`}>
                        {c.method === "correo" ? (
                          <Button variant="outline" size="sm" onClick={openMail}>
                            Por correo a {c.email}
                          </Button>
                        ) : (
                          <a
                            href={channelHref(c)}
                            onClick={() => track("apply_click", { jobId: job.id, method: c.method })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            {applyCta(c)}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        </Rise>

        <Rise step={2} className="flex flex-col gap-6">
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
              <p className="text-sm text-muted-foreground">{fit.missing.length > 0 ? `Tu CV no muestra: ${fit.missing.join(", ")}.` : "Tu CV cubre lo que pide."}</p>
              <p className="text-xs text-muted-foreground">Estimado con reglas, sin IA.</p>
            </section>
          )}

          <OfferSkills skills={job.skills} covered={profileCv ? covered : null} />

          <OfferList title="Qué harás" items={o.responsibilities} />
          <OfferList title="Qué piden" items={o.requirements} />
          <OfferList title="Se valora" items={o.niceToHave} />

          <p className="text-xs text-muted-foreground">
            Fuente: {job.sourceName === "manual" ? "Sooosh" : job.sourceName}
            {job.sourceUrl.startsWith("http") && (
              <>
                {" · "}
                <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  ver publicación original
                </a>
              </>
            )}
          </p>

          {onClose && (
            <Button variant="secondary" className="self-start xl:hidden" onClick={() => void share()}>
              <LinkIcon data-icon="inline-start" aria-hidden />
              Copiar enlace
            </Button>
          )}

          <div className="flex flex-wrap items-center gap-1">
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={notInterested}>
              No me interesa
            </Button>
            <PrivacyLink className="ml-auto text-muted-foreground" />
          </div>
        </Rise>

          </>
        }
        left={
          <>
        <Rise className={`hidden flex-col items-start gap-1 ${onClose ? "xl:flex" : "md:flex"}`}>
          {(job.isNew || job.origin === "manual") && (
            <div className="flex flex-wrap items-center gap-2">
              {job.origin === "manual" && <CuratedBadge />}
              {job.isNew && <NewBadge />}
            </div>
          )}
          <h1 className="text-lg font-medium">{job.title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
          {job.remoteScope && <p className="text-sm text-muted-foreground">{job.remoteScope}</p>}
          {job.origin === "manual" && (
            <p className="text-xs text-muted-foreground">{curatedDates(job)}</p>
          )}
        </Rise>
            <div className={`hidden gap-2 ${onClose ? "xl:flex" : "md:flex"}`}>{actions}</div>
            {profile && <div className={`flex ${onClose ? "xl:hidden" : "md:hidden"}`}>{adaptButton}</div>}
            {profile && (
              <>
                <CvChoice adapt={adaptation} />
                {!profile.validatedAt && <p className="text-xs text-muted-foreground">Tu CV aún no está validado: valídalo desde el inicio para que este CV use los datos que confirmaste.</p>}
                <AdaptPanel adapt={adaptation} />
              </>
            )}
            <OfferDescription paragraphs={job.description ?? []} />
            {!profile && <UploadCvPrompt />}
          </>
        }
        bar={bar}
      />
      <AdaptDrawer adapt={adaptation} offer={job.offer} />
      {mailTo.length > 0 && <ApplyEmailPanel open={mailOpen} onOpenChange={setMailOpen} job={{ title: job.title, company: job.company, sourceName: job.sourceName }} emails={mailTo} subject={apply?.subject} covered={fit?.covered ?? []} requirements={o.requirements} asks={apply?.asks} offerLanguage={o.language} />}
    </>
  )
}
