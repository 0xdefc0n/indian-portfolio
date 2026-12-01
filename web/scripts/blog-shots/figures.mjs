// Drawn figures for blog posts (M26), from the posts' own made-up examples. Not a copy of any product's screen.
//   PLAYWRIGHT=<path to playwright> CHROME=<chromium executable> node scripts/blog-shots/figures.mjs
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

import { annotate } from "./annotate.mjs"

const here = path.dirname(new URL(import.meta.url).pathname)
const web = path.resolve(here, "../..")
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright")
const GEIST = `data:font/woff2;base64,${readFileSync(path.join(web, "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2")).toString("base64")}`

// xirr-sip-family: the ₹10,000 monthly SIP from Dec 2025, worth ₹1,30,000 on 1 Dec 2026 → 15.72% (checked in the post).
const months = ["12-2025", "01-2026", "02-2026", "03-2026", "04-2026", "05-2026", "06-2026", "07-2026", "08-2026", "09-2026", "10-2026", "11-2026"]
const rows = [...months.map((m) => [`01-${m}`, "−10,000"]), ["01-12-2026", "1,30,000"]]
const sheet = `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face { font-family: Geist; src: url(${GEIST}) format("woff2"); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  body { background: #F6F4EF; font-family: Geist, sans-serif; color: #16150F; padding: 24px 28px 24px 28px; width: fit-content; }
  .bar { display: flex; align-items: center; gap: 10px; background: #fff; border: 1px solid #DDD8CC; border-radius: 10px; padding: 8px 12px; font-size: 15px; margin-bottom: 14px; }
  .bar b { color: #7A7466; font-weight: 500; width: 32px; }
  table { border-collapse: collapse; background: #fff; font-size: 15px; font-variant-numeric: tabular-nums; }
  th, td { border: 1px solid #E4E0D6; height: 30px; padding: 0 12px; }
  th { background: #EFECE5; color: #7A7466; font-weight: 500; }
  td.n { background: #EFECE5; color: #7A7466; text-align: center; width: 40px; }
  td.d { width: 170px; } td.a { width: 170px; text-align: right; } td.c { width: 170px; text-align: right; }
  td.neg { color: #9C2F35; } td.pos { color: #11703F; font-weight: 600; } td.r { font-weight: 600; background: #FBF4E2; }
</style></head><body>
  <div class="bar"><b>D2</b><span id="f">=XIRR(B2:B14, A2:A14)</span></div>
  <table>
    <tr><th></th><th>A</th><th>B</th><th>C</th><th>D</th></tr>
    <tr><td class="n">1</td><td class="d"><b>Date</b></td><td class="a"><b>Amount (₹)</b></td><td class="c"></td><td class="c"><b>XIRR</b></td></tr>
    ${rows.map(([d, a], i) => `<tr><td class="n">${i + 2}</td><td class="d" ${i === 0 ? 'id="d0"' : ""}>${d}</td><td class="a ${a.startsWith("−") ? "neg" : "pos"}" ${i === 0 ? 'id="a0"' : i === 12 ? 'id="last"' : ""}>${a}</td><td class="c"></td><td class="c ${i === 0 ? "r" : ""}" ${i === 0 ? 'id="res"' : ""}>${i === 0 ? "15.72%" : ""}</td></tr>`).join("")}
  </table>
</body></html>`

const browser = await chromium.launch({ executablePath: process.env.CHROME })
const page = await browser.newPage({ viewport: { width: 820, height: 600 }, deviceScaleFactor: 2 })
await page.setContent(sheet, { waitUntil: "load" })
await page.evaluate(() => document.fonts.ready)
await annotate(page, [
  { target: [page.locator("td.d").nth(1), page.locator("td.d").last()], n: 1, pad: 3, side: "top" },
  { target: [page.locator("#a0"), page.locator("td.neg").last()], n: 2, pad: 3, side: "right" },
  { target: page.locator("#last"), n: 3, pad: 3, side: "right" },
  { target: page.locator("#res"), n: 4, pad: 3 },
])
const file = path.join(web, "content/blog/xirr-sip-family/xirr-sheet.png")
await page.screenshot({ path: file, fullPage: true })
console.log(`figure: ${path.relative(web, file)}`)
await browser.close()
