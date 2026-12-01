"use client"

import { clearCv } from "@/app/cuenta/actions"
import { CvFileCard, cvFileDetail } from "@/components/cv/cv-file-card"
import { clearSearchProfile, useSearchProfile } from "@/lib/profile/search-profile"

/**
 * El CV de la persona en la columna izquierda de una oferta (1-dic-2026): la MISMA tarjeta (`CvFileCard`) de la pantalla de inicio, con su «x» y su confirmación. Al confirmar se quita el CV (y su archivo
 * subido) y la columna vuelve a pedir uno, ahí mismo. Como en el menú de inicio, sin la línea de afinidad ATS.
 */
export function OfferCvCard() {
  const profile = useSearchProfile()
  if (!profile) return null
  const remove = () => {
    if (profile.fileId && (profile.file?.size ?? 0) > 0) fetch(`/api/upload?id=${encodeURIComponent(profile.fileId)}`, { method: "DELETE" }).catch(() => {})
    clearSearchProfile()
    // También en la cuenta: el detalle del buscador no monta la sincronización del CV, y sin esto el CV volvería solo al recargar.
    void clearCv().catch(() => {})
  }
  return <CvFileCard file={{ name: profile.file?.name ?? "Mi CV", detail: cvFileDetail(profile.file, profile.file?.readMs), ats: null }} onChange={remove} />
}
