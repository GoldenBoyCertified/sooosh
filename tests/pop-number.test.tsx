import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { PopNumber } from "@/components/magic/pop-number"
import { POP, POP_IN, POP_OUT, popPlan } from "@/lib/number-pop"

const read = (f: string) => readFileSync(f, "utf8")
const text = (html: string) => html.replace(/<[^>]+>/g, "")

describe("«number pop-in» de transitions.dev (P9): qué dígitos giran", () => {
  it("al montar (sin número anterior) todos los dígitos entran, y los dos últimos van escalonados", () => {
    expect(popPlan("", "97")).toEqual([
      { char: "9", kind: "slot", old: undefined, stagger: 1 },
      { char: "7", kind: "slot", old: undefined, stagger: 2 },
    ])
    expect(popPlan("", "100").map((c) => c.stagger)).toEqual([0, 1, 2])
  })
  it("de 69 a 97 cambian los dos y cada uno trae su dígito viejo (el que sale hacia arriba)", () => {
    expect(popPlan("69", "97")).toEqual([
      { char: "9", kind: "slot", old: "6", stagger: 1 },
      { char: "7", kind: "slot", old: "9", stagger: 2 },
    ])
  })
  it("los dígitos iniciales que no cambian se quedan quietos: de 97 a 98 solo gira el último", () => {
    expect(popPlan("97", "98")).toEqual([
      { char: "9", kind: "same", stagger: 0 },
      { char: "8", kind: "slot", old: "7", stagger: 2 },
    ])
  })
  it("se alinea por la derecha: de 99 a 100 el dígito que antes no existía entra sin dígito viejo", () => {
    const p = popPlan("99", "100")
    expect(p.map((c) => c.old)).toEqual([undefined, "9", "9"])
    expect(p.every((c) => c.kind === "slot")).toBe(true)
  })
  it("lo que no es un dígito no se mueve", () => {
    expect(popPlan("1.450", "1.452").map((c) => c.kind)).toEqual(["same", "same", "same", "same", "slot"])
  })
})

describe("los fotogramas son los de la referencia (@keyframes p9-pop-in y p9-pop-out)", () => {
  it("la entrada: 21 fotogramas cada 5 %, parte pequeña, abajo y borrosa, se pasa de 1 (≈ 1,03) y termina asentada", () => {
    expect(POP_IN.times).toHaveLength(21)
    expect(POP_IN.times[0]).toBe(0)
    expect(POP_IN.times.at(-1)).toBe(1)
    for (const k of ["y", "scale", "opacity", "blur"] as const) expect(POP_IN[k], k).toHaveLength(21)
    expect(POP_IN.y[0]).toBe(`${POP.distance}em`) // 0,52 em abajo
    expect(POP_IN.scale[0]).toBe(0.7)
    expect(POP_IN.opacity[0]).toBe(0)
    expect(Math.max(...POP_IN.scale)).toBeCloseTo(1.03, 2) // el rebote
    expect(POP_IN.scale.at(-1)).toBe(1)
    expect(POP_IN.opacity.at(-1)).toBe(1)
    expect(POP_IN.blur.at(-1)).toMatch(/^blur\(0(\.0)?em\)$/)
    expect(parseFloat(POP_IN.y.at(-1)!)).toBe(0)
    expect(POP_IN.times.every((t, i, a) => i === 0 || t > a[i - 1])).toBe(true)
  })
  it("la salida: 11 fotogramas cada 10 %, sube 0,52 em, se encoge a 0,7, se desvanece y se desenfoca", () => {
    expect(POP_OUT.times).toHaveLength(11)
    expect(POP_OUT.y[0]).toBe("0.0em")
    expect(POP_OUT.y.at(-1)).toBe(`-${POP.exitDistance}em`)
    expect(POP_OUT.scale.at(-1)).toBe(0.7)
    expect(POP_OUT.opacity[0]).toBe(1)
    expect(POP_OUT.opacity.at(-1)).toBe(0)
  })
  it("los tiempos son los de la referencia: 600 ms de entrada, 155 ms de salida, 50 ms de espera y 40 ms de escalón", () => {
    expect(POP).toMatchObject({ dur: 0.6, exitDur: 0.155, enterDelay: 0.05, stagger: 0.04, distance: 0.52, lift: 0.125 })
  })
})

describe("PopNumber", () => {
  it("se lee como un solo número y sus dígitos no se anuncian por separado", () => {
    const html = renderToStaticMarkup(<PopNumber value="97" />)
    expect(html).toContain('role="text"')
    expect(html).toContain('aria-label="97"')
    expect(text(html)).toBe("97")
    expect(html.match(/aria-hidden="true"/g)!.length).toBeGreaterThanOrEqual(2)
  })
  it("usa cifras de ancho fijo (tabular) para que no baile el texto de al lado", () => {
    expect(renderToStaticMarkup(<PopNumber value="69" />)).toContain("tabular-nums")
  })
  it("con «reducir movimiento» cambia sin animar, y el estado anterior se guarda sin refs (React no lo permite en el render)", () => {
    const src = read("components/magic/pop-number.tsx")
    expect(src).toContain("useReducedMotion()")
    expect(src).toMatch(/if \(reduce\) return <span className=\{base\}>\{value\}<\/span>/)
    expect(src).not.toContain("useRef")
    expect(src).toContain('<span key={value}') // la clave reinicia el efecto en cada cambio
    expect(src).toContain("from ?? \"\"") // sin `from`, al montar entran todos los dígitos: también al recargar la página
  })
})

describe("el porcentaje de afinidad lo usa", () => {
  it("el título lleva el número como PopNumber y la pantalla le pasa el valor con el que se veía antes de ocultarse", () => {
    const ctx = read("components/ats/ats-context.tsx")
    expect(ctx).toContain('<PopNumber value={String(ats.percent)} from={fromPercent === undefined ? undefined : String(fromPercent)} />')
    const screen = read("components/ats/ats-screen.tsx")
    expect(screen).toContain("setFromPercent(heroAts && typeof heroAts.percent === \"number\" ? heroAts.percent : undefined)")
    expect(screen.match(/onClick=\{start\}/g)).toHaveLength(3) // generar, generar nueva versión e intentar de nuevo
  })
  it("el `scale` queda confinado a esta excepción: ningún otro movimiento de la app lo usa", () => {
    expect(read("lib/number-pop.ts")).toContain("ES la única animación de la app que usa `scale`")
    expect(read("lib/motion.ts")).toContain("lib/number-pop.ts") // la regla general lo dice y señala la excepción
  })
})
