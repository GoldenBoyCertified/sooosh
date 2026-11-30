import { describe, expect, it } from "vitest"
import { chosenEngine, MIN_CHARS_PER_IMAGE, ocrWithOcria, type OcriaLoader } from "@/lib/extract/ocr-ocria"

const img = new Uint8Array([1, 2, 3])
const fake = (texts: (string | Error)[]): OcriaLoader => async () => {
  let i = 0
  return { parse: async () => { const t = texts[i++]; if (t instanceof Error) throw t; return { text: t } } }
}

describe("OCRia-nano-1 (piloto)", () => {
  it("elige OCRia en Vercel y Tesseract en local, y OCR_ENGINE manda siempre", () => {
    expect(chosenEngine({})).toBe("tesseract")
    expect(chosenEngine({ VERCEL: "1" })).toBe("ocria")
    expect(chosenEngine({ VERCEL: "1", OCR_ENGINE: "tesseract" })).toBe("tesseract")
    expect(chosenEngine({ OCR_ENGINE: " OCRIA " })).toBe("ocria")
    expect(chosenEngine({ OCR_ENGINE: "otro" })).toBe("tesseract")
  })
  it("une las franjas con el separador", async () => {
    const a = "Juan Pérez ".repeat(4), b = "juan@correo.com ".repeat(3)
    const r = await ocrWithOcria([img, img], "\n", fake([a, b]))
    expect(r?.text).toBe(`${a.trim()}\n${b.trim()}`)
    expect(r?.pages).toBe(2)
  })
  it("devuelve null (→ Tesseract) si el paquete falla, la lectura falla o el texto es pobre", async () => {
    expect(await ocrWithOcria([img], "\n", async () => { throw new Error("no instalado") })).toBeNull()
    expect(await ocrWithOcria([img], "\n", fake([new Error("onnx")]))).toBeNull()
    expect(await ocrWithOcria([img, img], "\n", fake(["x".repeat(MIN_CHARS_PER_IMAGE * 2 - 1), ""]))).toBeNull()
    expect(await ocrWithOcria([], "\n", fake([]))).toBeNull()
  })
})
