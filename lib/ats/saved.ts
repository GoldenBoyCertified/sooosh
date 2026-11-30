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

/** Los avisos de una versión ATS (resumen de la IA, resumen recortado, cargos sin abreviar…), sacados del documento: los usa la generación y la versión guardada, así dicen lo mismo. */
export type AtsNotes = { summary: string | null; summaryFromCv: boolean; summaryReason: string | null; warnings: string[] }
export function atsNotes(doc: AtsDoc, summaryReason: string | null = null): AtsNotes {
  return {
    summary: doc.summarySource === "ia" ? ((doc.sections.find((s) => s.key === "summary")?.blocks[0] as { text?: string } | undefined)?.text ?? null) : null,
    summaryFromCv: doc.summarySource === "cv",
    // La guardada no recuerda el motivo exacto; si el CV no traía resumen y no se redactó uno, se dice igual.
    summaryReason: doc.summarySource === "none" ? (summaryReason ?? "no-disponible") : summaryReason,
    warnings: doc.warnings.filter((w) => w.code === "title-abbrev" || w.code === "order-kept" || w.code === "summary-cut").map((w) => w.message),
  }
}

/** Lo que recibe el navegador de la versión guardada: todo menos el documento (que se queda en el servidor y de donde salen los archivos). */
export type SavedAtsInfo = { generatedAt: string; cvValidatedAt: string; pdfName: string; docxName: string; pages: number; view: VerifyView; notes: AtsNotes }
export const savedInfo = (v: SavedAtsVersion): SavedAtsInfo => ({ generatedAt: v.generatedAt, cvValidatedAt: v.cvValidatedAt, pdfName: v.pdfName, docxName: v.docxName, pages: v.pages, view: v.view, notes: atsNotes(v.doc) })
