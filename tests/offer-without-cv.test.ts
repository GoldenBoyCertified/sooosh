import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

describe("oferta sin CV en la cuenta (1-dic-2026)", () => {
  for (const f of ["components/jobs/job-detail.tsx", "components/offers/offer-import.tsx"]) {
    it(`${f}: sin CV no hay «Adaptar mi CV» ni versión ATS; hay una caja para subirlo`, () => {
      const s = readFileSync(f, "utf8")
      expect(s).toMatch(/\{profile && \(\s*<Button variant="outline" className="flex-1" onClick=\{adapt\}>\s*Adaptar mi CV/)
      expect(s).toContain("<UploadCvPrompt onUpload={adapt} />")
    })
  }
})
