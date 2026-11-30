import type { AtsDoc } from "./model"
import type { VerifyView } from "./verify"

/**
 * Última versión ATS generada, guardada en la cuenta COMO DATOS (30-nov-2026, decisión de Juan): el documento ATS estructurado (`doc`, armado y verificado en el servidor), el resultado de su
 * verificación y de qué validación del CV salió. NUNCA los archivos: el PDF y el Word se vuelven a armar a partir de `doc` al descargar (sin IA, en segundos).
 */
export type SavedAtsVersion = {
  /** ISO 8601 */
  generatedAt: string
  /** `validatedAt` del CV del que salió: si la persona corrige y vuelve a validar su CV, esta versión queda desactualizada */
  cvValidatedAt: string
  doc: AtsDoc
  pdfName: string
  docxName: string
  pages: number
  view: VerifyView
}

/** ¿La versión guardada sigue siendo la del CV actual? */
export const isCurrentVersion = (v: Pick<SavedAtsVersion, "cvValidatedAt"> | null | undefined, validatedAt: string | undefined): boolean => !!v && !!validatedAt && v.cvValidatedAt === validatedAt

/** Lo que recibe el navegador de la versión guardada: todo menos el documento (que se queda en el servidor y de donde salen los archivos). */
export type SavedAtsInfo = { generatedAt: string; cvValidatedAt: string; pdfName: string; docxName: string; pages: number; view: VerifyView }
export const savedInfo = (v: SavedAtsVersion): SavedAtsInfo => ({ generatedAt: v.generatedAt, cvValidatedAt: v.cvValidatedAt, pdfName: v.pdfName, docxName: v.docxName, pages: v.pages, view: v.view })
