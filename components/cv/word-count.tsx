/** Cuenta las palabras (grupos de caracteres separados por espacios o saltos de línea) y los caracteres de un texto. */
export function countText(text: string): { words: number; chars: number } {
  const t = text.trim()
  return { words: t ? t.split(/\s+/).length : 0, chars: text.length }
}

/** Contador discreto bajo un campo de texto largo (Juan, 4-dic-2026): «128 palabras · 842 caracteres». Va asociado al campo con `aria-describedby` y no anuncia cada tecla a los lectores de pantalla. */
export function WordCount({ id, text, className }: { id: string; text: string; className?: string }) {
  const { words, chars } = countText(text)
  return (
    <p id={id} className={`text-xs tabular-nums text-muted-foreground ${className ?? ""}`}>
      {words.toLocaleString("es")} {words === 1 ? "palabra" : "palabras"} · {chars.toLocaleString("es")} {chars === 1 ? "carácter" : "caracteres"}
    </p>
  )
}
