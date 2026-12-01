import type { Metadata } from "next"
import { ProfileGate } from "@/components/auth/profile-gate"
import { OfferImport } from "@/components/offers/offer-import"

export const metadata: Metadata = { title: "Oferta · Sooosh" }

/** La oferta que la persona trae desde su navegador (favorito) o escribe a mano: se lee por etapas y se muestra ya separada en secciones. */
export default function OfertaImportPage() {
  return (
    <ProfileGate>
      <OfferImport />
    </ProfileGate>
  )
}
