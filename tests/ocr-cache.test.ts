import { describe, expect, it } from "vitest"
import { pickLangCache } from "@/lib/extract/ocr"

describe("carpeta de datos de idioma del OCR (Vercel: disco de solo lectura salvo /tmp)", () => {
  const ro = Object.assign(new Error("EACCES: permission denied, mkdir"), { code: "EACCES" })
  it("usa la primera carpeta si se puede crear", async () => {
    const made: string[] = []
    expect(await pickLangCache(async (d) => void made.push(d), ["/proyecto/data/tessdata", "/tmp/x"])).toBe("/proyecto/data/tessdata")
    expect(made).toEqual(["/proyecto/data/tessdata"])
  })
  it("si la del proyecto es de solo lectura, cae a la temporal", async () => {
    const mkdir = async (d: string) => {
      if (d.startsWith("/proyecto")) throw ro
    }
    expect(await pickLangCache(mkdir, ["/proyecto/data/tessdata", "/tmp/sooosh-tessdata"])).toBe("/tmp/sooosh-tessdata")
  })
  it("si ninguna sirve, lanza el último error (y el OCR lo convierte en un aviso claro)", async () => {
    await expect(pickLangCache(async () => { throw ro }, ["/a", "/b"])).rejects.toThrow(/EACCES/)
  })
})
