/**
 * Una señal que se cancela cuando se cancela CUALQUIERA de las dadas (`AbortSignal.any`), con respaldo para navegadores que no la tienen: Safari anterior a 17.4
 * (iOS 16 y anteriores) lanza «AbortSignal.any is not a function» y la búsqueda principal no cargaba (auditoría del 1-ene-2027).
 * El respaldo no deja escuchas colgadas: cada señal origen se escucha una sola vez y se suelta al primer aborto.
 */
export function anySignal(signals: AbortSignal[]): AbortSignal {
  const native = (AbortSignal as unknown as { any?: (s: AbortSignal[]) => AbortSignal }).any
  if (typeof native === "function") return native.call(AbortSignal, signals)
  const ctrl = new AbortController()
  const cleanups: (() => void)[] = []
  const abort = (reason: unknown) => {
    cleanups.forEach((c) => c())
    if (!ctrl.signal.aborted) ctrl.abort(reason)
  }
  for (const s of signals) {
    if (s.aborted) {
      abort(s.reason)
      break
    }
    const on = () => abort(s.reason)
    s.addEventListener("abort", on, { once: true })
    cleanups.push(() => s.removeEventListener("abort", on))
  }
  return ctrl.signal
}

/** `AbortSignal.timeout(ms)` con respaldo para Safari anterior a 16 (iOS 15). */
export function timeoutSignal(ms: number): AbortSignal {
  const native = (AbortSignal as unknown as { timeout?: (ms: number) => AbortSignal }).timeout
  if (typeof native === "function") return native.call(AbortSignal, ms)
  const ctrl = new AbortController()
  setTimeout(() => ctrl.abort(new DOMException("The operation timed out.", "TimeoutError")), ms)
  return ctrl.signal
}
