import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { FlowBlock, FlowPresence } from "@/components/motion/flow-block"

const src = readFileSync("components/motion/flow-block.tsx", "utf8")

describe("FlowBlock: los bloques se deslizan a su sitio en vez de saltar", () => {
  it("anima solo la POSICIÓN (nunca el tamaño: ningún texto se estira) con el resorte suave de las posiciones", () => {
    expect(src).toContain('layout="position"')
    expect(src).toContain("transition={{ layout: MOTION.spring }}")
    expect(src).not.toMatch(/scale|rotate|height:/)
  })
  it("con `presence` entra y sale con desenfoque + desplazamiento y con las duraciones estándar", () => {
    expect(src).toContain("initial: hidden")
    expect(src).toContain("animate: { opacity: 1, y: 0, filter: \"blur(0px)\"")
    expect(src).toContain("exit: { ...hidden, transition: TRANSITION_OUT }")
    expect(src).toContain("TRANSITION_IN")
  })
  it("al salir, el bloque sale del flujo de inmediato (popLayout) para que los demás se deslicen", () => {
    expect(src).toContain('<AnimatePresence mode="popLayout" initial={false}>')
  })
  it("respeta «reducir movimiento»: sin animar nada", () => {
    expect(src.match(/useReducedMotion\(\)/g)).toHaveLength(2)
    expect(src).toMatch(/if \(reduce\) return <div className=\{className\}>\{children\}<\/div>/)
    expect(src).toMatch(/if \(reduce\) return <>\{children\}<\/>/)
  })
  it("renderiza su contenido y su clase", () => {
    const html = renderToStaticMarkup(
      <FlowPresence>
        <FlowBlock className="x" presence key="a">
          <p>hola</p>
        </FlowBlock>
      </FlowPresence>,
    )
    expect(html).toContain("hola")
    expect(html).toContain('class="x"')
  })
})
