/**
 * Vidrio líquido del panel (PROTOTIPO, 7-dic-2026). Refracción real que funciona igual en Chrome y Safari:
 *  - `backdrop-filter: url(#filtro)` solo funciona en Chromium (Safari lo acepta y no dibuja nada), así que no se usa.
 *  - En su lugar, el servicio de fondo toma una CAPTURA de la pestaña (`captureVisibleTab`, cubierta por `activeTab`: solo existe tras pulsar el botón)
 *    y un shader WebGL dibuja el vidrio con esa imagen: desplazamiento en el borde (lente), desenfoque, aberración cromática, brillo de borde y tinte.
 *  - La captura vive solo en la memoria de esta página: no se guarda ni se envía. No se copia el DOM de la página ni se lee ningún campo.
 *  - Mientras se hace scroll la imagen se desplaza con la página; al terminar se vuelve a capturar (el panel se oculta unos milisegundos para no salir en la foto).
 *  - Sin captura, sin WebGL o con «reducir movimiento»: queda el vidrio simple de CSS (`data-glass="flat"`).
 * Los colores del tinte y del brillo se leen de los tokens del panel (`--card`, `--foreground`); no hay colores escritos aquí.
 */
export type GlassHooks = { hide(): void; show(): void; capture(): Promise<string | null> }
export type Glass = { mount(box: HTMLElement): void; destroy(): void; state(): GlassState }
export type GlassState = "pending" | "webgl" | "flat"

const VERT = `attribute vec2 a;varying vec2 v;void main(){v=a;gl_Position=vec4(a.x*2.0-1.0,1.0-a.y*2.0,0.0,1.0);}`
const FRAG = `precision mediump float;
varying vec2 v;
uniform sampler2D u_tex;
uniform vec2 u_size;uniform vec2 u_origin;uniform vec2 u_view;uniform vec2 u_scroll;
uniform float u_radius;uniform float u_bevel;uniform float u_blur;uniform float u_tintAmt;
uniform vec3 u_tint;uniform vec3 u_fg;
float sdf(vec2 p){vec2 q=abs(p-u_size*0.5)-(u_size*0.5-vec2(u_radius));return length(max(q,0.0))+min(max(q.x,q.y),0.0)-u_radius;}
vec3 scene(vec2 pos,int ch){vec2 uv=(pos+u_scroll)/u_view;vec3 c=texture2D(u_tex,clamp(uv,0.002,0.998)).rgb;return ch==0?vec3(c.r):ch==1?vec3(c.g):vec3(c.b);}
void main(){
  vec2 p=v*u_size;
  float d=sdf(p);
  float depth=-d;
  vec2 e=vec2(1.0,0.0);
  vec2 n=normalize(vec2(sdf(p+e.xy)-sdf(p-e.xy),sdf(p+e.yx)-sdf(p-e.yx))+vec2(0.00001));
  float t=clamp(depth/u_bevel,0.0,1.0);
  float k=pow(1.0-t,3.0);
  vec2 shift=n*k*u_bevel*1.15;
  vec2 base=u_origin+p;
  vec3 acc=vec3(0.0);
  for(int i=0;i<8;i++){
    float a=float(i)*2.39996;
    float r=sqrt((float(i)+0.5)/8.0)*u_blur;
    vec2 o=vec2(cos(a),sin(a))*r;
    acc.r+=scene(base+shift+o,0).r;
    acc.g+=scene(base+shift*1.07+o,1).g;
    acc.b+=scene(base+shift*1.14+o,2).b;
  }
  acc/=8.0;
  vec3 col=mix(acc,u_tint,u_tintAmt);
  float rim=exp(-depth*0.8);
  float spec=pow(max(dot(n,normalize(vec2(-0.6,-0.8))),0.0),3.0)*(1.0-t);
  col+=u_fg*(rim*0.22+spec*0.22);
  gl_FragColor=vec4(col,1.0);
}`

/** Un color del tema (cualquier sintaxis CSS, incluido oklch) convertido a RGB 0–1 con un lienzo 2D. `null` si el navegador no lo entiende. */
function tokenRgb(css: string): [number, number, number] | null {
  const c = document.createElement("canvas")
  c.width = c.height = 1
  const x = c.getContext("2d", { willReadFrequently: true })
  if (!x || !css) return null
  x.fillStyle = "#010203"
  x.fillStyle = css
  if (x.fillStyle === "#010203") return null // no lo reconoció
  x.fillRect(0, 0, 1, 1)
  const d = x.getImageData(0, 0, 1, 1).data
  return [d[0] / 255, d[1] / 255, d[2] / 255]
}

const frames = (n: number) => new Promise<void>((r) => (function f(i: number) { i <= 0 ? r() : requestAnimationFrame(() => f(i - 1)) })(n))

export function createGlass(hooks: GlassHooks): Glass {
  const canvas = document.createElement("canvas")
  canvas.className = "glass"
  canvas.setAttribute("aria-hidden", "true")
  let state: GlassState = "pending"
  let box: HTMLElement | null = null
  let ro: ResizeObserver | null = null
  let gl: WebGLRenderingContext | null = null
  let prog: WebGLProgram | null = null
  let tex: WebGLTexture | null = null
  const u: Record<string, WebGLUniformLocation | null> = {}
  let texReady = false
  let cap = { x: 0, y: 0 }
  let busy = false
  let lastCap = 0
  let raf = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let tint: [number, number, number] = [0, 0, 0]
  let fg: [number, number, number] = [1, 1, 1]
  let dead = false

  const set = (s: GlassState) => {
    state = s
    if (box) box.dataset.glass = s
    if (s === "flat") canvas.style.display = "none"
  }

  function init(): boolean {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false
    gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: true })
    if (!gl) return false
    const sh = (type: number, src: string) => {
      const s = gl!.createShader(type)!
      gl!.shaderSource(s, src)
      gl!.compileShader(s)
      return gl!.getShaderParameter(s, gl!.COMPILE_STATUS) ? s : null
    }
    const vs = sh(gl.VERTEX_SHADER, VERT)
    const fs = sh(gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return false
    prog = gl.createProgram()!
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    const a = gl.getAttribLocation(prog, "a")
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    for (const n of ["u_tex", "u_size", "u_origin", "u_view", "u_scroll", "u_radius", "u_bevel", "u_blur", "u_tintAmt", "u_tint", "u_fg"]) u[n] = gl.getUniformLocation(prog, n)
    tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    canvas.addEventListener("webglcontextlost", () => set("flat"))
    return true
  }

  function readTokens() {
    if (!box) return
    const cs = getComputedStyle(box)
    const t = tokenRgb(cs.getPropertyValue("--card").trim())
    const f = tokenRgb(cs.getPropertyValue("--foreground").trim())
    if (!t || !f) return set("flat")
    tint = t
    fg = f
  }

  function render() {
    raf = 0
    if (dead || !gl || !prog || !box || !texReady || state === "flat") return
    const r = box.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.round(r.width * dpr)
    const h = Math.round(r.height * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0, 0, w, h)
    const radius = parseFloat(getComputedStyle(box).borderTopLeftRadius) || 14
    gl.uniform1i(u.u_tex, 0)
    gl.uniform2f(u.u_size, r.width, r.height)
    gl.uniform2f(u.u_origin, r.left, r.top)
    gl.uniform2f(u.u_view, window.innerWidth, window.innerHeight)
    gl.uniform2f(u.u_scroll, window.scrollX - cap.x, window.scrollY - cap.y)
    gl.uniform1f(u.u_radius, radius)
    gl.uniform1f(u.u_bevel, Math.min(24, r.width / 2, r.height / 2))
    gl.uniform1f(u.u_blur, 6)
    gl.uniform1f(u.u_tintAmt, 0.62)
    gl.uniform3f(u.u_tint, ...tint)
    gl.uniform3f(u.u_fg, ...fg)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    if (state !== "webgl") set("webgl")
  }
  const schedule = () => {
    if (!raf && !dead) raf = requestAnimationFrame(render)
  }

  async function refresh() {
    if (busy || dead || state === "flat" || !gl) return
    busy = true
    try {
      const wait = lastCap + 700 - Date.now()
      if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      hooks.hide()
      await frames(2)
      cap = { x: window.scrollX, y: window.scrollY }
      const url = await hooks.capture().catch(() => null)
      hooks.show()
      lastCap = Date.now()
      if (!url || dead) return url === null ? set("flat") : undefined
      const img = new Image()
      img.src = url
      await img.decode()
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      texReady = true
      schedule()
    } catch {
      hooks.show()
      if (!texReady) set("flat")
    } finally {
      busy = false
    }
  }

  const later = () => {
    clearTimeout(timer)
    timer = setTimeout(() => void refresh(), 300)
  }
  const onScroll = () => {
    schedule()
    later()
  }
  const onResize = () => {
    schedule()
    later()
  }

  const started = init()
  if (!started) setTimeout(() => set("flat"))
  else {
    window.addEventListener("scroll", onScroll, { capture: true, passive: true })
    window.addEventListener("resize", onResize)
  }

  return {
    mount(b) {
      box = b
      b.prepend(canvas)
      b.dataset.glass = state
      if (!started || state === "flat") return set("flat")
      readTokens()
      ro?.disconnect()
      ro = new ResizeObserver(schedule)
      ro.observe(b)
      schedule()
      if (!texReady) void refresh()
    },
    destroy() {
      dead = true
      clearTimeout(timer)
      cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener("scroll", onScroll, { capture: true })
      window.removeEventListener("resize", onResize)
      canvas.remove()
      gl?.getExtension("WEBGL_lose_context")?.loseContext()
    },
    state: () => state,
  }
}
