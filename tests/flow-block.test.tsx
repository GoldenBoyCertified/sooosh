import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { FLOW_GAP, FlowBlock, FlowCollapse, FlowPresence } from "@/components/motion/flow-block"

const src = readFileSync("components/motion/flow-block.tsx", "utf8")

describe("FlowBlock: los bloques se deslizan a su sitio en vez de saltar", () => {
  it("anima solo la POSICIÓN (nunca el tamaño: ningún texto se estira) con el resorte suave de las posiciones", () => {
    expect(src).toContain('layout="position"')
    expect(src).toContain("transition={{ layout: MOTION.spring }}")
    expect(src.slice(0, src.indexOf("export const FLOW_GAP"))).not.toMatch(/scale|rotate|height:/) // FlowBlock/FlowPresence; `FlowCollapse` sí colapsa el alto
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
    expect(src.match(/useReducedMotion\(\)/g)).toHaveLength(3) // FlowBlock, FlowPresence y FlowCollapse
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

describe("FlowCollapse: ocultar un bloque colapsando su alto, muy suave", () => {
  it("el espacio que cede es el de gap-6 (24 px)", () => {
    expect(FLOW_GAP).toBe(24)
  })
  it("muestra su contenido cuando `show` y no deja nada cuando no", () => {
    expect(renderToStaticMarkup(<FlowCollapse show><p>hola</p></FlowCollapse>)).toContain("hola")
    expect(renderToStaticMarkup(<FlowCollapse show={false}><p>hola</p></FlowCollapse>)).not.toContain("hola")
  })
})
