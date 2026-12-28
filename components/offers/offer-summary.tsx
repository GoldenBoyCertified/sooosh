import { CheckIcon } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { buildFacts, type Fact } from "@/lib/jobs/facts"
import type { OfferCard } from "@/lib/jobs/offer-card"
import type { Offer } from "@/lib/schemas/offer"

/**
 * Presentación COMPARTIDA de una oferta (1-dic-2026): el detalle del buscador y el paso «Oferta» del asistente muestran los datos, las habilidades y las listas con
 * estos mismos componentes, así una oferta se ve igual venga de donde venga. Aquí no hay acciones (postular, guardar, correo): cada pantalla pone las suyas.
 */

type Level = "h2" | "h3" | "h4"

export function OfferList({ title, items, as: Heading = "h2" }: { title: string; items: string[]; as?: Level }) {
  if (items.length === 0) return null
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <Heading className="text-sm font-medium">{title}</Heading>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  )
}

export function OfferFacts({ facts }: { facts: Fact[] }) {
  if (facts.length === 0) return null
  return (
    <dl className="grid auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3">
      {facts.map((f) => (
        <div key={f.key} className="flex min-w-0 flex-col justify-between gap-2 rounded-xl bg-muted px-3 py-2">
          <dt className="text-xs text-muted-foreground">{f.label}</dt>
          <dd className="text-sm break-words">{f.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** `covered`: lo que el CV de la persona ya muestra (en minúsculas); `null` si no hay CV con el que comparar. */
export function OfferSkills({ skills, covered, as: Heading = "h2" }: { skills: string[]; covered: ReadonlySet<string> | null; as?: Level }) {
  if (skills.length === 0) return null
  return (
    <section className="flex flex-col gap-2" aria-label="Habilidades">
      <Heading className="text-sm font-medium">Habilidades</Heading>
      <ul className="flex flex-wrap gap-2">
        {skills.map((s) => {
          const has = !!covered && covered.has(s.toLowerCase())
          return (
            <li key={s} className="max-w-full min-w-0">
              <Badge variant={has ? "default" : "secondary"} className="max-w-full">
                {has && <CheckIcon data-icon="inline-start" aria-hidden />}
                <span className="truncate">{s}</span>
                {has && <span className="sr-only"> (tu CV lo muestra)</span>}
              </Badge>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** La oferta completa: cabecera, datos, habilidades y las tres listas. Con la «tarjeta» (`card`) trae ubicación, modalidad, contrato, nivel y sueldo; sin ella, solo lo que dice la estructura. */
export function OfferSummary({ offer, card, subtitle, covered = null }: { offer: Offer; card?: OfferCard; subtitle?: string; covered?: ReadonlySet<string> | null }) {
  const facts = buildFacts({ offer, workMode: card?.workMode ?? null, remoteScope: card?.remoteScope ?? null, employmentType: card?.employmentType ?? null, seniority: card?.seniority ?? null, postedAt: null, salary: card?.salary ?? null }, new Date(), { compact: true })
  const where = [subtitle, card?.locationText].filter(Boolean).join(" · ")
  const skills = card?.skills.length ? card.skills : (offer.tools ?? [])
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-medium">{offer.title}</h3>
        {where && <p className="text-sm text-muted-foreground">{where}</p>}
        {card?.remoteScope && <p className="text-sm text-muted-foreground">{card.remoteScope}</p>}
      </div>
      <OfferFacts facts={facts} />
      <OfferSkills skills={skills} covered={covered} as="h4" />
      <OfferList title="Qué harás" items={offer.responsibilities} as="h4" />
      <OfferList title="Qué piden" items={offer.requirements} as="h4" />
      <OfferList title="Se valora" items={offer.niceToHave} as="h4" />
    </div>
  )
}
