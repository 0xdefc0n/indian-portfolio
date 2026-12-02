// Screenshots of PocketFolio itself for the blog (M26), from DEMO data only: the synthetic engine fixture with made-up
// people, real company names with made-up weights, and a made-up benchmark score. Funds keep generic names (no fund
// house), so no real fund is shown with invented returns or a score (owner, 2026-12-01: real stock names, not "Sample").
// Never point this at a real account.
//
//   npm run build && npx vite preview --port 4173 &
//   PLAYWRIGHT=<path to playwright> CHROME=<chromium executable> node scripts/blog-shots/app.mjs
// Writes PNGs (2×) into content/blog/<slug>/. The blog build converts them to WebP.
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

import { annotate, around } from "./annotate.mjs"

const here = path.dirname(new URL(import.meta.url).pathname)
const web = path.resolve(here, "../..")
const out = (slug, file) => path.join(web, "content/blog", slug, file)
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright")
const BASE = process.env.BASE ?? "http://localhost:4173"

// ---- demo family (made up) ----
const snap = JSON.parse(readFileSync(path.join(web, "../engine/tests/fixtures/golden_snapshot.json"), "utf8"))
const NAMES = { "Alpha Sample Person": "Asha Demo", "Beta Sample Person": "Vikram Demo" }
const portfolio = JSON.parse(
  JSON.stringify(snap)
    .replaceAll(/Alpha Sample Person|Beta Sample Person/g, (n) => NAMES[n])
    .replaceAll("Synth Industries Limited", "Reliance Industries Ltd")
    .replaceAll("Synth ", ""),
)
const valueDate = portfolio.members.map((m) => m.value_date).sort().at(-1)
const byName = (s) => portfolio.holdings.find((h) => h.name.includes(s))
const flexi = byName("Flexi Cap"), nifty = byName("Nifty 50"), liquid = byName("Liquid"), stock = byName("Reliance")

const S = (n, name, sector) => [`INE0DEMO${String(n).padStart(4, "0")}`, { symbol: null, name, sector, type: "EQUITY" }]
// Real companies and sectors; the ISINs are placeholders and the weights below are made up.
const STOCKS = {
  Bank: S(1, "HDFC Bank Ltd", "Financial Services"), Software: S(2, "Infosys Ltd", "Information Technology"),
  Telecom: S(3, "Bharti Airtel Ltd", "Telecommunication"), Motors: S(4, "Mahindra & Mahindra Ltd", "Automobiles"),
  Consumer: S(5, "ITC Ltd", "FMCG"), Pharma: S(6, "Sun Pharmaceutical Industries Ltd", "Healthcare"),
  Power: S(7, "NTPC Ltd", "Power"), Cement: S(8, "UltraTech Cement Ltd", "Construction Materials"),
  Finance: S(9, "ICICI Bank Ltd", "Financial Services"),
}
const ID = Object.fromEntries(Object.entries(STOCKS).map(([k, [isin]]) => [k, isin]))
ID.Industries = stock.isin // the share Asha also holds directly
portfolio.stocks = {
  enabled: true,
  month: "2026-10",
  oldest_month: "2026-10",
  unmatched: [],
  no_stocks: [],
  look_through: {},
  pending: 0,
  refreshing: false,
  stocks: { ...Object.fromEntries(Object.values(STOCKS)), [stock.isin]: { symbol: null, name: "Reliance Industries Ltd", sector: "Oil, Gas & Consumable Fuels", type: "EQUITY" }, CASH: { symbol: null, name: "Cash and equivalents", sector: null, type: null } },
  funds: {
    [flexi.isin]: [[ID.Bank, 8.4], [ID.Software, 7.1], [ID.Industries, 5.2], [ID.Telecom, 4.0], [ID.Motors, 3.6], [ID.Pharma, 3.1], [ID.Finance, 2.9], [ID.Cement, 2.4], [ID.Power, 2.1], ["CASH", 6.0]],
    [nifty.isin]: [[ID.Bank, 12.6], [ID.Industries, 9.4], [ID.Software, 6.8], [ID.Telecom, 4.6], [ID.Consumer, 4.2], [ID.Finance, 3.4], [ID.Motors, 2.7], [ID.Power, 2.0], [ID.Pharma, 1.8]],
  },
}
const asOf = valueDate
for (const h of portfolio.holdings) {
  if (h.isin === flexi.isin)
    h.score = {
      // post 6's worked example: eight years, 2 points a year ahead, 6 and 7 of every 10 rolling periods → 68
      score: 68, reason: null, index: "Nifty 500 TRI", as_of: asOf, months: 96, since: "2018-11-01", excess: 2.0, consistency: 65,
      horizons: [{ years: 3, fund: 16.2, index: 14.6 }, { years: 5, fund: 18.6, index: 17.1 }],
      rolling: [{ years: 3, windows: 85, beat: 60 }, { years: 5, windows: 61, beat: 70 }], sector: null, growth_option: true,
    }
  else if (h.isin === nifty.isin) h.score = { score: null, reason: "index_fund", index: null, as_of: asOf }
  else if (h.isin === liquid.isin) h.score = { score: null, reason: "not_equity", index: null, as_of: asOf }
  else if (h.isin === stock.isin) h.score = { score: 55, reason: null, index: "Nifty 500 TRI", as_of: asOf, months: 120, since: "2016-11-01", excess: -0.6, consistency: 58, horizons: [{ years: 3, fund: 13.1, index: 14.6 }, { years: 5, fund: 18.4, index: 17.1 }], rolling: [{ years: 5, windows: 61, beat: 58 }], sector: null }
}

const total = portfolio.members.reduce((s, m) => s + m.total, 0)
const series = []
let v = total * 0.97
for (let i = 29; i >= 0; i--) {
  const d = new Date(`${valueDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - i)
  if ([0, 6].includes(d.getUTCDay())) continue
  const change = Math.round(v * (i === 0 ? 0.0042 : 0.004 * Math.sin(i * 1.7)))
  series.push({ date: d.toISOString().slice(0, 10), value: v + change, change, pct: change / v, flag: null })
  v += change
}
const today = series.at(-1)
const share = (x) => ({ change: today.change * x, pct: today.pct })
const API = {
  "/api/me": { user: { name: "Asha Demo", email: "asha@example.com", image: null }, household: { id: "demo", created_at: 0 }, consent_ok: true, notice_version: "x" },
  "/api/portfolio": portfolio,
  "/api/portfolio/daily": {
    as_of: valueDate, coverage: { updated: portfolio.holdings.length, total: portfolio.holdings.length },
    today: { change: today.change, pct: today.pct, by_member: portfolio.members.map((m) => ({ member_id: m.id, ...share(m.total / total) })), by_fund: portfolio.holdings.map((h) => ({ member_id: h.member_id, isin: h.isin, nav_date: valueDate, ...share(h.value / total) })) },
    series, notes: { units_as_of: valueDate, units_exact: true, estimated: { instalments: 0, amount: 0 }, excluded: 0 },
  },
  "/api/portfolio/status": { status: "ready" },
  "/api/market/status": { latest_nav_date: valueDate, coverage_pct: 100, final: true },
  "/api/jobs": { jobs: [] },
  "/api/assets": { assets: [] },
  "/api/config": { features: {}, kfintech_form_url: "", turnstile_site_key: "x" },
}

// ---- shots ----
const browser = await chromium.launch({ executablePath: process.env.CHROME })
let errors = 0
async function open(url, { width = 1280, height = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "dark", serviceWorkers: "block" })
  await ctx.addInitScript(() => localStorage.setItem("theme", "dark"))
  const page = await ctx.newPage()
  page.on("pageerror", (e) => {
    errors++
    console.log(`page error: ${e.message}`)
  })
  await page.route("**/api/**", (route) => {
    const body = API[new URL(route.request().url()).pathname]
    return body ? route.fulfill({ json: body }) : route.fulfill({ status: 404, json: { ok: false, code: "not_found" } })
  })
  await page.goto(`${BASE}${url}`)
  return page
}
// No motion, and the sticky app header stays at the top of the page instead of covering what's being shot.
const still = (page) => page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important} header{position:static!important}" })
const done = (page, file) => {
  console.log(`shot: ${path.relative(web, file)}`)
  return page.context().close()
}

// The main post and the parents post: the family view, everyone together, each member a tap away.
{
  const page = await open("/")
  await page.getByText("Top holdings").first().waitFor()
  await still(page)
  await page.waitForTimeout(800)
  const file = out("track-family-mutual-funds-one-place", "family-overview.png")
  // The right-hand column: the Family card down to the last asset-class card.
  const family = await page.locator("section", { has: page.getByRole("heading", { name: "Family", exact: true }) }).first().boundingBox()
  const gold = await page.getByText("Gold & silver", { exact: true }).first().locator("xpath=ancestor::*[contains(@class,'rounded')][1]").boundingBox()
  const x = family.x - 12
  const clip = { x, y: family.y - 12, width: family.width + 24, height: gold.y + gold.height + 12 - (family.y - 12) }
  await page.screenshot({ path: file, clip })
  // The parents post shows the same view.
  await page.screenshot({ path: out("add-parents-spouse-investments", "family-overview.png"), clip })
  await done(page, file)
}

// The main post: "Add asset", then the upload form (a made-up file name; nothing is uploaded).
{
  const page = await open("/")
  await page.getByText("Top holdings").first().waitFor()
  await still(page)
  await page.getByRole("button", { name: "Add asset" }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByText("Mutual funds", { exact: true }).waitFor()
  await page.waitForTimeout(400)
  await annotate(page, [
    { target: dialog.getByRole("button", { name: /Mutual funds/ }), n: 1, pad: 4 },
    { target: dialog.getByRole("button", { name: /Stocks & ETFs/ }), n: 2, pad: 4 },
  ])
  let file = out("track-family-mutual-funds-one-place", "add-asset.png")
  await page.screenshot({ path: file, clip: await around(page, [dialog], 48) })
  console.log(`shot: ${path.relative(web, file)}`)

  await dialog.getByRole("button", { name: /Mutual funds/ }).click()
  await dialog.locator("#u-file").setInputFiles({ name: "Asha-CAMS-statement.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%demo\n") })
  await dialog.getByRole("button", { name: "Has a password? Add it" }).click()
  await dialog.locator("#u-password").fill("Meera#2026")
  await page.waitForTimeout(300)
  await annotate(page, [
    { target: dialog.locator('label[for="u-file"]').last(), n: 1, pad: 4 },
    { target: dialog.locator("#u-password"), n: 2, pad: 4 },
    { target: dialog.locator('button[type="submit"]'), n: 3, pad: 4 },
  ])
  file = out("track-family-mutual-funds-one-place", "upload-form.png")
  await page.screenshot({ path: file, clip: await around(page, [dialog], 48) })
  await done(page, file)
}

// The broker post: "Stocks & ETFs" → "Broker file", with "Where to download a holdings statement" open.
{
  const page = await open("/")
  await page.getByText("Top holdings").first().waitFor()
  await still(page)
  await page.getByRole("button", { name: "Add asset" }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: /Stocks & ETFs/ }).click()
  await dialog.getByRole("radio", { name: "Broker file" }).click()
  await dialog.getByText("Where to download a holdings statement").click()
  await page.waitForTimeout(400)
  await annotate(page, [
    { target: dialog.getByRole("radio", { name: "Broker file" }), n: 1, pad: 4, side: "top" },
    { target: dialog.locator('label[for="u-file"]').last(), n: 2, pad: 4 },
    { target: dialog.locator("details").first(), n: 3, pad: 4 },
  ])
  const file = out("download-holdings-file-zerodha-groww-dhan", "broker-upload.png")
  await page.screenshot({ path: file, clip: await around(page, [dialog], 48) })
  await done(page, file)
}

await browser.close()
console.log(`page errors: ${errors}`)
process.exit(errors ? 1 : 0)
