/**
 * Lee una respuesta NDJSON (una línea JSON por evento) y entrega cada evento a `onEvent` según llega. Es el mismo formato de `/api/ats` y `/api/cv/parse`; aquí en una sola función para
 * las pantallas nuevas. Una línea que no es JSON se ignora (un corte de red no debe romper la pantalla).
 */
export async function readNdjson<T>(res: Response, onEvent: (e: T) => void): Promise<void> {
  const reader = res.body?.getReader()
  if (!reader) return
  const dec = new TextDecoder()
  let buf = ""
  const line = (raw: string) => {
    if (!raw.trim()) return
    try {
      onEvent(JSON.parse(raw) as T)
    } catch {
      /* línea incompleta o no JSON */
    }
  }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf("\n")) >= 0) {
      line(buf.slice(0, nl))
      buf = buf.slice(nl + 1)
    }
  }
  line(buf)
}
