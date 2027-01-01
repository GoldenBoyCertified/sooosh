import { afterEach, describe, expect, it, vi } from "vitest"
import { anySignal } from "@/lib/util/abort"

/** Auditoría 1-ene-2027, I9: `AbortSignal.any` no existe en Safari anterior a 17.4. */

describe("anySignal", () => {
  afterEach(() => vi.restoreAllMocks())
  const withoutNative = () => {
    const original = (AbortSignal as unknown as { any?: unknown }).any
    ;(AbortSignal as unknown as { any?: unknown }).any = undefined
    return () => {
      ;(AbortSignal as unknown as { any?: unknown }).any = original
    }
  }

  it("con el método nativo, lo usa", () => {
    const a = new AbortController()
    const s = anySignal([a.signal, AbortSignal.timeout(60_000)])
    expect(s.aborted).toBe(false)
    a.abort()
    expect(s.aborted).toBe(true)
  })

  it("SIN el método nativo (Safari antiguo) también se cancela con cualquiera de las señales", () => {
    const restore = withoutNative()
    try {
      const a = new AbortController()
      const b = new AbortController()
      const s = anySignal([a.signal, b.signal])
      expect(s.aborted).toBe(false)
      b.abort(new Error("b"))
      expect(s.aborted).toBe(true)
      expect((s.reason as Error).message).toBe("b")
      a.abort() // no falla al abortar otra vez
    } finally {
      restore()
    }
  })

  it("SIN el método nativo, una señal ya cancelada cancela al instante", () => {
    const restore = withoutNative()
    try {
      const a = new AbortController()
      a.abort()
      expect(anySignal([new AbortController().signal, a.signal]).aborted).toBe(true)
    } finally {
      restore()
    }
  })

  it("SIN el método nativo, el tiempo de espera también cancela", async () => {
    const restore = withoutNative()
    try {
      const s = anySignal([new AbortController().signal, AbortSignal.timeout(20)])
      await new Promise((r) => setTimeout(r, 60))
      expect(s.aborted).toBe(true)
    } finally {
      restore()
    }
  })

  it("SIN el método nativo, al cancelar se sueltan las escuchas de las demás señales", () => {
    const restore = withoutNative()
    try {
      const a = new AbortController()
      const b = new AbortController()
      const remove = vi.spyOn(b.signal, "removeEventListener")
      anySignal([a.signal, b.signal])
      a.abort()
      expect(remove).toHaveBeenCalled()
    } finally {
      restore()
    }
  })
})

import { timeoutSignal } from "@/lib/util/abort"
describe("timeoutSignal", () => {
  it("sin AbortSignal.timeout nativo (iOS 15) igual se cancela a tiempo", async () => {
    const original = (AbortSignal as unknown as { timeout?: unknown }).timeout
    ;(AbortSignal as unknown as { timeout?: unknown }).timeout = undefined
    try {
      const s = timeoutSignal(20)
      expect(s.aborted).toBe(false)
      await new Promise((r) => setTimeout(r, 60))
      expect(s.aborted).toBe(true)
    } finally {
      ;(AbortSignal as unknown as { timeout?: unknown }).timeout = original
    }
  })
})
