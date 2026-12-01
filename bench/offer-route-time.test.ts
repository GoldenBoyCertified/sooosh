import { readFileSync } from "node:fs"
import { it } from "vitest"
import { POST } from "@/app/api/offer/route"

it("tiempo de /api/offer (stream, aislado)", { timeout: 300_000 }, async () => {
  const text = readFileSync(process.env.BENCH_OFFER_TEXT!, "utf8")
  for (let i = 0; i < 2; i++) {
    const t0 = Date.now()
    const res = await POST(new Request("http://x/api/offer", { method: "POST", body: JSON.stringify({ text, stream: true, isolated: true, link: "https://co.indeed.com/x" }) }))
    const r = res.body!.getReader()
    const dec = new TextDecoder()
    for (;;) {
      const { done, value } = await r.read()
      if (done) break
      console.log(`+${Date.now() - t0} ms`, dec.decode(value).slice(0, 60).replace(/\n/g, " "))
    }
  }
})
