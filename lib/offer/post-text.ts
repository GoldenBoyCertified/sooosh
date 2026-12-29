/**
 * El texto de una publicación de LinkedIn, ya limpio para leerlo con las mismas reglas que una oferta (Juan, 28-dic-2026). LinkedIn y los reclutadores escriben con trucos de formato que rompen
 * cualquier lector de texto: negritas hechas con letras matemáticas Unicode («𝗖𝗶𝘂𝗱𝗮𝗱» no es «Ciudad» para un buscador), viñetas de emoji («✔», «✅», «👉»), guiones pegados («-Experiencia»)
 * y títulos de sección con adornos. Todo se reduce a texto plano con viñetas «- » y títulos limpios. No cambia ninguna palabra.
 */
const BULLET_EMOJI = /^[\s]*(?:[\p{Extended_Pictographic}\u2714\u2705\u2611\u2713\u27A1\u25AA\u25FE\u25CF\u25CB\u25E6\u279C\u2192\u2022\u00B7*])\uFE0F?\s*/u
const DECOR = /[\p{Extended_Pictographic}\uFE0F\u200D]/gu

export function normalizePostText(raw: string): string {
  const out: string[] = []
  for (const original of raw.normalize("NFKC").split("\n")) {
    let line = original.replace(/\u00A0/g, " ").replace(/[ \t]+/g, " ").trim()
    if (!line) {
      out.push("")
      continue
    }
    const isHeading = /[:：?]$/.test(line.replace(DECOR, "").trim())
    const bullet = BULLET_EMOJI.exec(line)
    if (bullet && bullet[0].trim() && !isHeading) {
      line = "- " + line.slice(bullet[0].length).replace(DECOR, "").trim()
    } else if (/^-\S/.test(line)) {
      line = "- " + line.slice(1)
    } else {
      // adornos al comienzo y al final («🎅 🌲 DISEÑADOR UX/UI ☃»); se conservan en medio del texto (🇨🇴 junto a un país no estorba)
      const stripped = line.replace(/^[\s\p{Extended_Pictographic}\uFE0F\u200D]+/u, "").replace(/[\s\p{Extended_Pictographic}\uFE0F\u200D]+$/u, "")
      line = stripped || line
    }
    out.push(line)
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim()
}
