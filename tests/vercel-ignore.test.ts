import { spawnSync } from "node:child_process"
import { describe, expect, it } from "vitest"

/** 1 = Vercel construye y publica; 0 = salta el despliegue. */
const run = (message?: string) =>
  spawnSync("sh", ["scripts/vercel-ignore.sh"], { env: { PATH: process.env.PATH, ...(message === undefined ? {} : { VERCEL_GIT_COMMIT_MESSAGE: message }) } as unknown as NodeJS.ProcessEnv }).status

describe("scripts/vercel-ignore.sh", () => {
  it("publica solo si el título del commit lleva [publicar]", () => {
    expect(run("fix(ats): algo [publicar]")).toBe(1)
    expect(run("fix(ats): algo [publicar]\n\ndetalle")).toBe(1)
  })
  it("salta los commits normales, aunque el cuerpo mencione la marca", () => {
    expect(run("docs: estado")).toBe(0)
    expect(run("docs: regla\n\nSolo se publica con [publicar].")).toBe(0)
    expect(run("fix: publicar sin corchetes")).toBe(0)
  })
  it("construye si no hay mensaje de commit (despliegue manual)", () => {
    expect(run()).toBe(1)
    expect(run("")).toBe(1)
  })
})
