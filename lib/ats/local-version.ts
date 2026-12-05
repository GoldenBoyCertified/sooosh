import type { CV } from "@/lib/schemas/cv"
import type { AtsDesign } from "./design"
import type { VerifyView } from "./verify"

/**
 * Última versión ATS generada, guardada EN ESTE NAVEGADOR (30-nov-2026): sirve a cualquier CV, esté validado o no. El guardado en la cuenta (`SavedAtsVersion`) exige un CV validado (es el que vive en la
 * cuenta), así que quien usaba «Optimizar para ATS» sin validar no recuperaba nada al recargar. Aquí van los dos archivos en base64 (unos cientos de KB): descargar y volver a ver el resultado es
 * inmediato y no depende del servidor. `cvStamp` es la huella del CV del que salió: si el CV cambia, la versión deja de valer.
 */
export type LocalAtsVersion = {
  /** ISO 8601 */
  generatedAt: string
  cvStamp: string
  /** huella del diseño (fuente, tamaño, márgenes…) con el que se generaron los archivos: si la persona cambia el diseño, esta versión ya no vale */
  designStamp?: string
  pdf: { name: string; base64: string }
  docx: { name: string; base64: string }
  pages: number
  view: VerifyView
}

/** Huella corta del contenido del CV (FNV-1a de 32 bits sobre su JSON): cualquier cambio en el CV cambia la huella. */
export function cvStamp(cv: CV): string {
  const s = JSON.stringify(cv)
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `${(h >>> 0).toString(16)}-${s.length}`
}

/** Huella del diseño: cualquier cambio de diseño cambia la huella. */
export const designStamp = (d: AtsDesign): string => JSON.stringify([d.font, d.bodyPt, d.titleSize, d.headerAlign, d.titleWeight, d.lineHeight, d.marginMm, d.sectionGap, d.headings, d.bullet, d.bulletIndent, d.groupRoles, d.roleFormat, d.roleDates, d.roleLine, d.roleDot, d.paper, d.pages, d.compact, d.keepTogether, d.footer])

/**
 * ¿La versión guardada en el navegador es la de ESTE CV y de ESTE diseño? Los archivos guardados se generaron con el diseño de ese momento (1-dic-2026): si la persona cambia la fuente, el tamaño u otro ajuste, o la versión
 * es anterior a que se guardara el diseño, ya no vale y hay que generarla de nuevo (si no, se seguiría viendo y descargando el diseño viejo).
 */
export const isLocalCurrent = (v: LocalAtsVersion | null | undefined, cv: CV, design: AtsDesign): v is LocalAtsVersion => !!v && v.cvStamp === cvStamp(cv) && v.designStamp === designStamp(design)

/** Lee con cuidado lo que viene del almacenamiento: forma mínima o nada (un dato roto no debe romper la pantalla). */
export function parseLocalVersion(x: unknown): LocalAtsVersion | undefined {
  const v = x as Partial<LocalAtsVersion> | null | undefined
  const file = (f: unknown) => !!f && typeof (f as { name?: unknown }).name === "string" && typeof (f as { base64?: unknown }).base64 === "string"
  if (!v || typeof v.generatedAt !== "string" || typeof v.cvStamp !== "string" || !file(v.pdf) || !file(v.docx) || typeof v.pages !== "number" || !v.view || typeof v.view.percent !== "number") return undefined
  return v as LocalAtsVersion
}
