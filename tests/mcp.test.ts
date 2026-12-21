import { describe, expect, it } from "vitest"
import { API_KEY_FORMAT, hashApiKey, newApiKey } from "@/lib/api-key"
import { handleRpc, TOOLS, type McpBackend } from "@/lib/mcp/server"

type R = { content: { text: string }[]; isError?: boolean; protocolVersion: string; capabilities: unknown; tools: { name: string; description: string }[] }
const job = { id: "11111111-1111-4111-8111-111111111111", titulo: "Diseñador/a de producto", empresa: "Acme", ubicacion: "Bogotá", modalidad: "remoto", contrato: null, nivel: "senior", publicada: null, salario: null, habilidades: [], enlace: "https://sooosh.vercel.app/ofertas/x" }
const calls: unknown[] = []
const backend: McpBackend = {
  search: async (p) => (calls.push(p), { total: 1, jobs: [job] }),
  job: async (id) => (id === job.id ? { ...job, descripcion: "texto", comoPostular: null } : null),
  saved: async () => [],
  week: async () => ({ cierranPronto: [], cerraronEstaSemana: [], llevanTiempoGuardadas: [], guardadasEstaSemana: 0 }),
  saveLink: async (url) => (url.includes("malo") ? { ok: false, mensaje: "No se pudo guardar." } : { ok: true, mensaje: "Guardada en Sooosh." }),
}
const rpc = (method: string, params?: unknown, id: unknown = 1) => handleRpc({ jsonrpc: "2.0", id, method, params }, backend) as Promise<{ result: R; error?: { code: number; message: string } }>
const textOf = (r: Awaited<ReturnType<typeof rpc>>) => r.result.content[0].text

describe("servidor MCP de Sooosh", () => {
  it("initialize responde con la versión pedida si la conoce, y con la más nueva si no", async () => {
    expect((await rpc("initialize", { protocolVersion: "2025-03-26" })).result.protocolVersion).toBe("2025-03-26")
    expect((await rpc("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion).toBe("2025-06-18")
    expect((await rpc("initialize", {})).result.capabilities).toEqual({ tools: {} })
  })
  it("las notificaciones no llevan respuesta", async () => {
    expect(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, backend)).toBeNull()
  })
  it("lista las cinco herramientas, todas con esquema y descripción en español", async () => {
    const { tools } = (await rpc("tools/list")).result
    expect(tools.map((t: { name: string }) => t.name)).toEqual(["buscar_ofertas", "ver_oferta", "mis_guardadas", "mi_semana", "guardar_enlace"])
    expect(tools).toBe(TOOLS)
    for (const t of tools) expect(t.description.length).toBeGreaterThan(20)
  })
  it("buscar_ofertas aplica valores por defecto y el tope de 20", async () => {
    calls.length = 0
    const r = await rpc("tools/call", { name: "buscar_ofertas", arguments: { texto: "ux" } })
    expect(calls[0]).toMatchObject({ q: "ux", region: "LATAM", limit: 10 })
    expect(JSON.parse(textOf(r)).ofertas).toHaveLength(1)
    const big = await rpc("tools/call", { name: "buscar_ofertas", arguments: { limite: 500 } })
    expect(big.result.isError).toBe(true)
    expect(textOf(big)).toContain("limite")
  })
  it("rechaza argumentos mal formados sin llegar a la base", async () => {
    calls.length = 0
    for (const args of [{ pais: "Colombia!!" }, { modalidad: "volando" }, { nivel: "dios" }]) {
      const r = await rpc("tools/call", { name: "buscar_ofertas", arguments: args })
      expect(r.result.isError, JSON.stringify(args)).toBe(true)
    }
    expect((await rpc("tools/call", { name: "ver_oferta", arguments: { id: "no-es-uuid" } })).result.isError).toBe(true)
    expect(calls).toHaveLength(0)
  })
  it("ver_oferta distingue la que existe de la que no", async () => {
    expect(JSON.parse(textOf(await rpc("tools/call", { name: "ver_oferta", arguments: { id: job.id } }))).descripcion).toBe("texto")
    const none = await rpc("tools/call", { name: "ver_oferta", arguments: { id: "22222222-2222-4222-8222-222222222222" } })
    expect(none.result.isError).toBe(true)
  })
  it("guardar_enlace marca error cuando no se pudo guardar y exige una URL", async () => {
    expect((await rpc("tools/call", { name: "guardar_enlace", arguments: { url: "https://ejemplo.com/ok" } })).result.isError).toBeUndefined()
    expect((await rpc("tools/call", { name: "guardar_enlace", arguments: { url: "https://ejemplo.com/malo" } })).result.isError).toBe(true)
    expect((await rpc("tools/call", { name: "guardar_enlace", arguments: { url: "no es url" } })).result.isError).toBe(true)
  })
  it("herramienta o método inexistentes devuelven error de protocolo", async () => {
    expect((await rpc("tools/call", { name: "borrar_todo", arguments: {} })).error?.code).toBe(-32602)
    expect((await rpc("recursos/list")).error?.code).toBe(-32601)
    expect(((await handleRpc("hola", backend)) as { error: { code: number } }).error.code).toBe(-32600)
    expect(((await handleRpc({ jsonrpc: "1.0", id: 1, method: "ping" }, backend)) as { error: { code: number } }).error.code).toBe(-32600)
  })
  it("no hay ninguna herramienta que borre o edite", () => {
    for (const t of TOOLS) expect(t.name).not.toMatch(/borrar|eliminar|editar|actualizar|delete|update|remove/)
  })
})

describe("clave del asistente", () => {
  it("tiene prefijo propio (no se confunde con la del Atajo), forma fija y solo se guarda su hash", () => {
    const k = newApiKey()
    expect(API_KEY_FORMAT.test(k)).toBe(true)
    expect(k.startsWith("sa_")).toBe(true)
    expect(API_KEY_FORMAT.test(k.replace("sa_", "sk_"))).toBe(false)
    expect(hashApiKey(k)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashApiKey(k)).not.toContain(k)
    expect(newApiKey()).not.toBe(k)
  })
})
