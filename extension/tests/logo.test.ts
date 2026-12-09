import {readFileSync} from "node:fs"
import path from "node:path"
import { describe, expect, test } from "vitest"
import { LOGO_PIECES, LOGO_SILHOUETTE } from "../panel/logo"

describe("logo del panel", () => {
  test("usa los mismos trazos que components/brand/logo.tsx", () => {
    const src = readFileSync(path.join(__dirname, "..", "..", "components", "brand", "logo.tsx"), "utf8")
    expect(src).toContain(JSON.stringify(LOGO_SILHOUETTE))
    for (const p of LOGO_PIECES) expect(src).toContain(JSON.stringify(p))
  })
})
