import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

/**
 * Fuentes de Pangram Pangram («Free for Personal Use») que viven en `fonts/` (NO se suben al repositorio, que es público: su licencia no permite repartirlas). Juan escribió a Pangram Pangram y confirmó el 2-dic-2026
 * que puede usarlas mientras la app no sea un producto comercial. Se incrustan en el PDF (Chromium guarda solo los caracteres usados, nunca el juego completo, como pide su licencia).
 * La licencia gratuita solo trae tres pesos: el más grueso (Extrabold, Ultrabold o Semibold) hace de negrita. Si los archivos no están en el disco, la fuente no se usa y se cae a Times New Roman.
 */
export type LocalFontFile = { weight: 400 | 600 | 700; style?: "italic"; file: string }
export const LOCAL_FONTS: Record<string, { dir: string; files: LocalFontFile[] }> = {
  "PP Altera Text": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraText-Regular.otf" }, { weight: 700, file: "PPAlteraText-Extrabold.otf" }] },
  "PP Altera Serif": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraSerif-Regular.otf" }, { weight: 700, file: "PPAlteraSerif-Extrabold.otf" }] },
  "PP Altera Carve": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraCarve-Regular.otf" }, { weight: 700, file: "PPAlteraCarve-Extrabold.otf" }] },
  "PP Altera Wedge": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraWedge-Regular.otf" }, { weight: 700, file: "PPAlteraWedge-Extrabold.otf" }] },
  "PP Altera Sharpe": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraSharpe-Regular.otf" }, { weight: 700, file: "PPAlteraSharpe-Extrabold.otf" }] },
  "PP Altera Ancient": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraAncient-Regular.otf" }, { weight: 700, file: "PPAlteraAncient-Extrabold.otf" }] },
  "PP Altera Elegant": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraElegant-Regular.otf" }, { weight: 700, file: "PPAlteraElegant-Extrabold.otf" }] },
  "PP Altera Sans": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraSans-Regular.otf" }, { weight: 700, file: "PPAlteraSans-Extrabold.otf" }] },
  "PP Altera Sleek": { dir: "PP Altera - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPAlteraSleek-Regular.otf" }, { weight: 700, file: "PPAlteraSleek-Extrabold.otf" }] },
  "PP Fragment Serif": { dir: "PP Fragment - Free for Personal Use v2.0/otf", files: [{ weight: 400, file: "PPFragment-SerifRegular.otf" }, { weight: 700, file: "PPFragment-SerifExtraBold.otf" }, { weight: 400, style: "italic", file: "PPFragment-SerifRegularItalic.otf" }, { weight: 700, style: "italic", file: "PPFragment-SerifExtraBoldItalic.otf" }] },
  "PP Fragment Sans": { dir: "PP Fragment - Free for Personal Use v2.0/otf", files: [{ weight: 400, file: "PPFragment-SansRegular.otf" }, { weight: 700, file: "PPFragment-SansExtraBold.otf" }] },
  "PP Fragment Glare": { dir: "PP Fragment - Free for Personal Use v2.0/otf", files: [{ weight: 400, file: "PPFragment-GlareRegular.otf" }, { weight: 700, file: "PPFragment-GlareExtraBold.otf" }] },
  "PP Museum": { dir: "PP Museum - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPMuseum-Regular.otf" }, { weight: 700, file: "PPMuseum-Ultrabold.otf" }] },
  "PP Neue Montreal": { dir: "PP Neue Montreal - Free for Personal Use v3.0/otf", files: [{ weight: 400, file: "PPNeueMontreal-Regular.otf" }, { weight: 600, file: "PPNeueMontreal-Semibold.otf" }, { weight: 700, file: "PPNeueMontreal-Extrabold.otf" }] },
  "PP Neue Corp Normal": { dir: "PP Neue Corp - Free for Personal Use v1.0/otf", files: [{ weight: 400, file: "PPNeueCorp-NormalMedium.otf" }, { weight: 700, file: "PPNeueCorp-NormalUltrabold.otf" }] },
}

const ROOT = path.join(process.cwd(), "fonts")
const cache = new Map<string, string | null>()

/** ¿Están los archivos de esta fuente en `fonts/`? */
export const hasLocalFont = (font: string): boolean => !!LOCAL_FONTS[font] && LOCAL_FONTS[font].files.every((f) => existsSync(path.join(ROOT, LOCAL_FONTS[font].dir, f.file)))

/** CSS `@font-face` con los archivos en base64 (el PDF se arma sin red), o `null` si la fuente no es local o faltan los archivos. */
export function localFontCss(font: string): string | null {
  if (cache.has(font)) return cache.get(font)!
  const def = LOCAL_FONTS[font]
  let css: string | null = null
  if (def && hasLocalFont(font)) {
    css = def.files.map((f) => `@font-face{font-family:"${font}";font-weight:${f.weight};font-style:${f.style ?? "normal"};src:url(data:font/otf;base64,${readFileSync(path.join(ROOT, def.dir, f.file)).toString("base64")}) format("opentype")}`).join("\n")
  }
  cache.set(font, css)
  return css
}
