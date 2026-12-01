import { describe, expect, it } from "vitest"
import { rewriteBulletWithFigure } from "@/lib/ai/bullet-figure"
import { POST } from "@/app/api/bullet/route"

const seq = (...texts: string[]) => {
  let i = 0
  return { name: "fake", generateStructured: async () => ({ data: { text: texts[Math.min(i++, texts.length - 1)] } }) } as never
}
const bullet = "Diseñé el flujo de registro de la aplicación móvil."

describe("logros con cifras reales", () => {
  it("incluye el dato de la persona y pasa el verificador", async () => {
    const r = await rewriteBulletWithFigure({ bullet, datum: "bajó 30 % el abandono", provider: seq("Diseñé el flujo de registro de la aplicación móvil y bajé 30 % el abandono.") })
    expect(r.text).toContain("30 %")
  })
  it("sin una cifra en el dato no hay nada que reescribir", async () => {
    expect((await rewriteBulletWithFigure({ bullet, datum: "mucho", provider: seq("x") })).reason).toBe("sin-dato")
  })
  it("una cifra que la persona NO dio se rechaza (también tras reintentar)", async () => {
    const r = await rewriteBulletWithFigure({ bullet, datum: "30 % menos abandono", provider: seq("Diseñé el flujo de registro y reduje 45 % el abandono.") })
    expect(r.text).toBeNull()
    expect(r.reason).toBe("no-paso-verificacion")
  })
  it("si el resultado no trae la cifra de la persona, no se ofrece", async () => {
    const r = await rewriteBulletWithFigure({ bullet, datum: "30 % menos abandono", provider: seq("Diseñé el flujo de registro de la aplicación móvil reduciendo el abandono.") })
    expect(r.text).toBeNull()
    expect(r.violations?.join(" ")).toContain("falta 30")
  })
  it("una herramienta o dato nuevo (Figma, 12 personas) no pasa", async () => {
    const r = await rewriteBulletWithFigure({ bullet, datum: "30 % menos abandono", provider: seq("Diseñé en Figma el flujo con un equipo de 12 personas y 30 % menos abandono.") })
    expect(r.text).toBeNull()
  })
  it("el reintento corrige si el primero inventó", async () => {
    const r = await rewriteBulletWithFigure({ bullet, datum: "30 % menos abandono", provider: seq("Diseñé el flujo con Figma y 30 % menos abandono.", "Diseñé el flujo de registro de la aplicación móvil con 30 % menos abandono.") })
    expect(r.text).toContain("30 %")
  })
  it("sin IA se dice por qué, no se rompe", async () => {
    const down = { name: "x", generateStructured: async () => { throw new Error("sin IA") } } as never
    expect((await rewriteBulletWithFigure({ bullet, datum: "30 %", provider: down })).reason).toBe("ia-no-disponible")
  })
  it("la ruta valida lo que recibe", async () => {
    const r = await POST(new Request("http://x/api/bullet", { method: "POST", body: JSON.stringify({ bullet: "corto" }) }))
    expect(r.status).toBe(400)
  })
})
