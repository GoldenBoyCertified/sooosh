import { BellIcon, CircleCheckIcon, InfoIcon, UsersIcon, MailIcon, CheckIcon, GhostIcon, CircleXIcon, FlameIcon, HandHelpingIcon, HandshakeIcon, PercentIcon, TriangleAlertIcon } from "@/components/icons"
import type { TileBadge } from "@/components/magic/tile-badges"

/** Las marcas que puede llevar una tarjeta, definidas UNA vez (qué ícono, qué color y qué dice cada una en el detalle). Orden de importancia: lo que pasa con la oferta primero. */
export const mineMark = (what: "oferta" | "empresa" = "oferta"): TileBadge => ({ key: "mine", label: "Agregada por ti", detail: what === "oferta" ? "La agregaste tú, a mano, con su enlace." : "La agregaste tú a mano.", icon: HandHelpingIcon, tone: "pink" })
export const alertMark: TileBadge = { key: "alert", label: "De tus alertas", detail: "Entró sola desde una alerta de empleo de tu correo.", icon: BellIcon, tone: "neutral" }
export const ghostMark = (level: "posible" | "probable"): TileBadge => ({ key: "ghost", label: level === "probable" ? "Probable oferta fantasma" : "Posible oferta fantasma", detail: "Señales de que quizá no lleve a una contratación. Abre la oferta para ver por qué.", icon: GhostIcon, tone: level === "probable" ? "danger" : "neutral" })
export const curatedMark: TileBadge = { key: "curated", label: "Curated by Sooosh", detail: "Una persona de Sooosh la revisó y la cargó a mano.", icon: HandshakeIcon, tone: "pink" }
/** La oferta se postula enviando el CV a un correo (uno o varios): las que se revisan y se aplican más rápido. */
export const mailMark = (emails: string[]): TileBadge => ({ key: "mail", label: "Aplica vía mail", detail: emails.length === 1 ? `Se postula por correo: ${emails[0]}.` : `Se postula por correo (${emails.length} direcciones): ${emails.slice(0, 3).join(", ")}.`, icon: MailIcon, tone: "red" })
/** Aviso general de una empresa para quedar en su base de candidatos: no es un puesto concreto. No se oculta (puede ser la única puerta de entrada); se avisa. */
export const talentPoolMark: TileBadge = { key: "talent-pool", label: "Bolsa de talento", detail: "No es un puesto concreto: es un aviso para quedar en la base de candidatos de la empresa.", icon: UsersIcon, tone: "neutral" }
/** Señal de calidad (puntaje de `lib/jobs/quality.ts`, sin número): «Completa» (≥ 70) o «Poca información» (< 40). Entre 40 y 69 no hay marca. El detalle dice por qué, con las señales que más pesaron. */
export const qualityMark = (kind: "complete" | "poor", why: string[] | null | undefined): TileBadge => {
  const reasons = (why ?? []).filter(Boolean)
  const because = reasons.length ? ` ${reasons.join(" · ")}.` : ""
  return kind === "complete"
    ? { key: "quality", label: "Completa", detail: `Trae la información para decidir.${because}`, icon: CircleCheckIcon, tone: "neutral" }
    : { key: "quality", label: "Poca información", detail: `Cuenta poco del puesto: revisa el enlace original.${because}`, icon: InfoIcon, tone: "neutral" }
}
export const newMark: TileBadge = { key: "new", label: "Nueva", detail: "Entró a Sooosh hace menos de 48 horas.", icon: FlameIcon, tone: "red" }
export const closedMark: TileBadge = { key: "closed", label: "Cerrada", detail: "El enlace de la oferta ya no está abierto.", icon: CircleXIcon, tone: "danger" }
export const problemMark: TileBadge = { key: "problem", label: "Con fallos", detail: "La última lectura de esta empresa falló.", icon: TriangleAlertIcon, tone: "danger" }
export const fitMark = (fit: { score: number; match: boolean }): TileBadge =>
  fit.match
    ? { key: "fit", label: "Match con tu CV", detail: "Tu CV encaja con lo que pide la oferta.", icon: CheckIcon, tone: "strong", text: `${fit.score} %` }
    : { key: "fit", label: "Encaje con tu CV", detail: "Qué tanto coincide tu CV con la oferta.", icon: PercentIcon, tone: "neutral", text: `${fit.score}` }
