import type { CV } from "@/lib/schemas/cv"
import { syncExtensionProfile } from "@/lib/extension/bridge-client"
import { parseAccountResume, type AccountResume } from "@/lib/profile/resume-shape"

/**
 * El perfil de «Your resume» en este navegador (Juan, 3-dic-2026): un almacén APARTE del CV que la persona sube. Subir un CV nuevo nunca lo toca; solo se cambia al guardar el formulario o al
 * traer el de la cuenta (`ResumeSync`). Cada guardado lleva su fecha, para decidir cuál manda entre este navegador y la cuenta.
 */
export const RESUME_KEY = "sooosh:perfil-resume:v1"
export const RESUME_REMOTE_EVENT = "sooosh:perfil-resume-remoto"

let onChange: (() => void) | null = null
/** Lo usa `ResumeSync` para subir a la cuenta cada guardado local. */
export const setResumeChangeListener = (fn: (() => void) | null) => void (onChange = fn)

export function getResume(): AccountResume | null {
  try {
    const raw = localStorage.getItem(RESUME_KEY)
    return raw ? parseAccountResume(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

/** El formulario guardó: se escribe aquí y se avisa para subirlo a la cuenta. */
export function saveResume(cv: CV): boolean {
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify({ cv, updatedAt: new Date().toISOString() } satisfies AccountResume))
    onChange?.()
    void syncExtensionProfile(cv)
    return true
  } catch {
    return false
  }
}

/** Llegó el perfil de la cuenta (más reciente que el de aquí): se guarda sin volver a subirlo y se avisa al formulario abierto. */
export function applyRemoteResume(r: AccountResume): void {
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify(r))
    window.dispatchEvent(new CustomEvent(RESUME_REMOTE_EVENT, { detail: r }))
    void syncExtensionProfile(r.cv)
  } catch {
    /* sin almacenamiento */
  }
}
