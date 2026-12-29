/**
 * Registro de «recargar al jalar hacia abajo» (app instalada). Cada pantalla con datos propios registra aquí cómo volver a pedirlos; el gesto
 * (`components/pwa/pull-to-refresh.tsx`) llama a todas las registradas a la vez. Una pantalla nueva con listas se suma con `onPullRefresh` y no toca el gesto.
 */
const handlers = new Set<() => Promise<unknown> | void>()

/** Registra cómo recargar una pantalla. Devuelve la función que la quita (úsala en la limpieza del efecto). */
export function onPullRefresh(fn: () => Promise<unknown> | void): () => void {
  handlers.add(fn)
  return () => void handlers.delete(fn)
}

/** Ejecuta todas las recargas registradas y espera a que terminen (máx. `maxMs`, para que el indicador no se quede girando si algo falla). */
export async function runPullRefresh(maxMs = 6000): Promise<void> {
  const all = Promise.allSettled([...handlers].map((h) => Promise.resolve().then(h)))
  await Promise.race([all, new Promise((r) => setTimeout(r, maxMs))])
}
