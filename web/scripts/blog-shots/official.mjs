// Screenshots of official CAS and MITRA pages for the blog (M26), marked up with the step numbers the posts use.
// Example values only (asha@example.com, ABCDE1234F, a made-up password that shows as dots). The script fills a few
// fields and picks options so the reader sees what to choose; it never submits a form, never touches a captcha, never
// signs in. Each page is opened once per run, so run it only when a site changes.
//
//   PLAYWRIGHT=<path to playwright> CHROME=<chromium executable> node scripts/blog-shots/official.mjs [name…]
// Names: cams kfintech nsdl cdsl mitra-link mitra. No names = all. Writes PNGs (2×) into content/blog/<slug>/.
import { writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

import { annotate, around } from "./annotate.mjs"

const here = path.dirname(new URL(import.meta.url).pathname)
const web = path.resolve(here, "../..")
const out = (slug, file) => path.join(web, "content/blog", slug, file)
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright")

const CAS = "cas-statement-download-password"
const PARENTS = "find-parents-mutual-funds-shares"
const EMAIL = "asha@example.com"
const PAN = "ABCDE1234F"
const PASSWORD = "Meera#2026" // the post's own example; password boxes show it as dots
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

/** Hides fixed and sticky things (cookie bars, chat bubbles, pop-ups, floating buttons) that would cover the form. */
const hideFloating = (page) =>
  page.evaluate(() => {
    document.documentElement.classList.remove("cdk-global-scrollblock")
    for (const e of document.querySelectorAll("body *")) {
      const p = getComputedStyle(e).position
      if (p === "fixed" || p === "sticky") e.style.setProperty("display", "none", "important")
    }
  })

/** The box the reader sees as the field (Material's outline, or the nearest bordered wrapper), without its label. */
async function bordered(page, input, tag) {
  const picked = await input.first().evaluate((e, tag) => {
    const scope = e.closest("mat-form-field")
    let n = scope?.querySelector(".mat-form-field-outline, .mdc-notched-outline, .mat-form-field-flex, .mat-mdc-text-field-wrapper")
    if (!n) {
      n = e
      while (n.parentElement && n !== document.body) {
        const cs = getComputedStyle(n)
        if (parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderBottomWidth) > 0 && n.getBoundingClientRect().height >= 24) break
        n = n.parentElement
      }
      if (n === document.body) n = e
    }
    n.dataset.pfBox = tag
    return `${n.tagName.toLowerCase()}.${[...n.classList].slice(0, 2).join(".")}`
  }, tag)
  console.log(`  ${tag}: marked ${picked}`)
  return page.locator(`[data-pf-box="${tag}"]`)
}

/** An invisible box over several fields, so one outline and one badge can cover a pair (e.g. password and confirm). */
async function union(page, locators, tag) {
  const bs = []
  for (const l of locators) {
    const b = await l.first().boundingBox()
    bs.push({ x: b.x + (await page.evaluate(() => scrollX)), y: b.y + (await page.evaluate(() => scrollY)), w: b.width, h: b.height })
  }
  await page.evaluate(({ bs, tag }) => {
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y))
    const d = document.createElement("div")
    d.dataset.pfBox = tag
    Object.assign(d.style, { position: "absolute", left: `${x}px`, top: `${y}px`, width: `${Math.max(...bs.map((b) => b.x + b.w)) - x}px`, height: `${Math.max(...bs.map((b) => b.y + b.h)) - y}px`, pointerEvents: "none" })
    document.body.append(d)
  }, { bs, tag })
  return page.locator(`[data-pf-box="${tag}"]`)
}

/** Fails with the names of any marks the page no longer has (sites get redesigned), instead of a bare timeout. */
async function check(named) {
  const missing = []
  for (const [name, l] of Object.entries(named)) if ((await l.count()) === 0) missing.push(name)
  if (missing.length) throw new Error(`not on the page any more: ${missing.join(", ")}`)
}

/** Screenshot of `locators`' union plus margins (left margin leaves room for the badges), in page coordinates. */
async function shoot(page, file, locators, { margin = 40, left = 60, top = margin, bottom = margin, cdp = false } = {}) {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  const c = await around(page, locators, 0)
  const vw = page.viewportSize().width
  const x = Math.max(0, c.x - left)
  const clip = { x, y: Math.max(0, c.y - top), width: Math.min(vw, c.x + c.width + margin) - x, height: c.height + top + bottom }
  if (cdp) {
    // Some sites keep a web font "loading" forever, and page.screenshot waits on fonts; the DevTools call doesn't.
    const s = await (await page.context().newCDPSession(page)).send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...clip, scale: 2 } })
    writeFileSync(file, Buffer.from(s.data, "base64"))
  } else await page.screenshot({ path: file, fullPage: true, clip })
  console.log("wrote", path.relative(web, file))
}

const SHOTS = {
  // CAS post, "How do I get a CAS from CAMS?", steps 2–5
  async cams(page) {
    await page.goto("https://www.camsonline.com/Investors/Statements/Consolidated-Account-Statement", { waitUntil: "domcontentloaded", timeout: 90000 })
    await page.waitForSelector("#password", { timeout: 60000 })
    await page.waitForTimeout(4000)
    await page.keyboard.press("Escape") // the awareness pop-up
    await page.waitForTimeout(800)
    await hideFloating(page)
    await page.getByText("Detailed (Includes transaction listing)").click()
    await page.waitForTimeout(800)
    await page.locator("#mat-input-0, input[placeholder='Email']").first().fill(EMAIL)
    await page.locator("#password").fill(PASSWORD)
    await page.locator("#confirmPassword").fill(PASSWORD)
    await page.locator("body").click({ position: { x: 5, y: 5 } })
    const type = page.locator("mat-radio-group").filter({ hasText: "Detailed" })
    const period = page.getByText("Specific Period", { exact: true }).locator("xpath=ancestor::*[contains(., 'Current Financial Year')][1]")
    const listing = page.locator("mat-radio-group").filter({ hasText: "zero balance" })
    const email = await bordered(page, page.locator("input[placeholder='Email']"), "email")
    const pws = await union(page, [await bordered(page, page.locator("#password"), "pw"), await bordered(page, page.locator("#confirmPassword"), "cpw")], "pws")
    const submit = page.locator("button").filter({ hasText: "Reset" }) // not getByRole: the pop-up leaves the page aria-hidden
    console.log("cams options:", (await page.locator("mat-radio-button").allInnerTexts()).map((t) => t.trim().replace(/\s+/g, " ")).join(" | "))
    await check({ type, period, listing, email, pws, submit })
    await annotate(page, [{ target: type, n: 2 }, { target: period, n: 2 }, { target: listing, n: 3 }, { target: email, n: 4 }, { target: pws, n: 5 }])
    const heading = page.getByText("STATEMENT TYPE", { exact: false }).first()
    await shoot(page, out(CAS, "cams-cas-form.png"), [heading, type, period, listing, email, pws, submit], { top: 16, bottom: 14 })
  },

  // CAS post, "How do I get a CAS from KFintech?", steps 2–4
  async kfintech(page) {
    await page.goto("https://mfs.kfintech.com/investor/General/ConsolidatedAccountStatement", { waitUntil: "commit", timeout: 120000 })
    await page.waitForSelector("#txtEmailId", { timeout: 90000 })
    await page.waitForTimeout(6000)
    await hideFloating(page)
    await page.locator("#zerobalfolio").check()
    // Left on Summary: the "With zero balance folio" box only shows for Summary (Detailed swaps it for a period).
    await page.locator("#txtEmailId").fill(EMAIL)
    await page.locator("#txtPassword").fill(PASSWORD)
    await page.locator("#rpsd").fill(PASSWORD)
    await page.locator("body").click({ position: { x: 5, y: 5 } })
    await page.waitForTimeout(1200) // let the floating labels finish moving up before measuring them
    const type = page.locator("#defaultChecked").locator("xpath=ancestor::*[.//input[@id='defaultUnchecked']][1]")
    const label = (text) => page.locator("label").filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) })
    // Each outline takes in the field's floating label, so the outline doesn't strike through it.
    const choice = await union(page, [type, page.locator("#zerobalfolio"), page.locator("label[for='zerobalfolio']")], "choice")
    const email = await union(page, [label("Enter Email ID"), page.locator("#txtEmailId")], "email")
    const pw = await union(page, [label("Enter Password"), page.locator("#txtPassword")], "pw")
    const rpw = await union(page, [label("Re-Enter Password"), page.locator("#rpsd")], "rpw")
    const captcha = page.locator("#CaptchaInput")
    await check({ type, choice, email, pw, rpw, captcha })
    await annotate(page, [{ target: choice, n: 2 }, { target: email, n: 3 }, { target: pw, n: 4 }, { target: rpw, n: 4 }, { target: captcha, n: 4 }])
    await shoot(page, out(CAS, "kfintech-cas-form.png"), [choice, email, pw, rpw, captcha], { top: 14, bottom: 24, cdp: true })
  },

  // CAS post, "How do I get my NSDL eCAS?", step 1
  async nsdl(page) {
    await page.goto("https://nsdlcas.nsdl.com/ecas/ecas.php", { waitUntil: "domcontentloaded", timeout: 90000 })
    await page.waitForSelector("#casId", { timeout: 60000 })
    await page.waitForTimeout(3000)
    await hideFloating(page)
    await page.locator("#panId").fill(PAN)
    const casId = page.locator("#casId")
    const pan = page.locator("#panId")
    const captcha = page.locator("#captcha_code")
    const heading = page.getByText("SUBSCRIBE TO e-CAS", { exact: false }).first()
    const submit = page.locator("#submitBtn")
    await annotate(page, [{ target: casId, n: 1 }, { target: pan, n: 1 }, { target: captcha, n: 1 }])
    await shoot(page, out(CAS, "nsdl-ecas-subscribe.png"), [heading, casId, pan, captcha, submit], { top: 24, bottom: 24, margin: 60 })
  },

  // CAS post, "How do I get my CDSL eCAS?", step 2
  async cdsl(page) {
    await page.goto("https://www.cdslindia.com/CAS/LoginCAS.aspx", { waitUntil: "domcontentloaded", timeout: 90000 })
    await page.waitForSelector("#txtpan", { timeout: 60000 })
    await page.waitForTimeout(4000)
    await hideFloating(page)
    await page.locator("#txtpan").fill(PAN)
    const row = (id) => page.locator("#" + id)
    const title = page.getByText("Log into CAS", { exact: false }).first()
    const submit = page.locator("#btnSubmit")
    const robot = page.locator("iframe[src*='recaptcha/api2/anchor']")
    await annotate(page, [{ target: row("txtpan"), n: 2 }, { target: row("txtboid"), n: 2 }, { target: row("txtdob"), n: 2 }])
    await shoot(page, out(CAS, "cdsl-cas-login.png"), [title, row("txtpan"), row("txtboid"), row("txtdob"), robot, submit], { top: 24, bottom: 24 })
  },

  // Parents post, "What is MITRA?", step 1: the link on MF Central's home page
  async "mitra-link"(page) {
    await page.goto("https://www.mfcentral.com/", { waitUntil: "domcontentloaded", timeout: 90000 })
    await page.waitForTimeout(5000)
    const link = page.locator("a[href*='links/mitra']").filter({ visible: true }).first()
    await annotate(page, [{ target: link, n: 1 }])
    // The nav items sit close together, so the badge goes under the outline here instead of beside it.
    await page.evaluate(() => {
      const [ring, badge] = document.querySelectorAll("[data-pf-mark]")
      const r = ring.getBoundingClientRect()
      Object.assign(badge.style, { left: `${r.left + scrollX + r.width / 2 - 14}px`, top: `${r.bottom + scrollY + 8}px` })
    })
    await page.evaluate(() => window.scrollTo(0, 0))
    const b = await link.boundingBox()
    await page.screenshot({ path: out(PARENTS, "mfcentral-mitra-link.png"), fullPage: true, clip: { x: 0, y: 0, width: page.viewportSize().width, height: Math.round(b.y + b.height + 70) } })
    console.log("wrote", path.relative(web, out(PARENTS, "mfcentral-mitra-link.png")))
  },

  // Parents post, "What is MITRA?", step 2: the PAN box MITRA asks for first
  async mitra(page) {
    await page.goto("https://app.mfcentral.com/links/mitra", { waitUntil: "domcontentloaded", timeout: 90000 })
    await page.waitForSelector("#textinput", { timeout: 60000 })
    await page.waitForTimeout(3000)
    // Left empty: MITRA checks the PAN as you type, and the example PAN would show a red "not valid" line.
    const field = page.locator("#textinput")
    const title = page.getByText("MITRA", { exact: true }).first()
    const proceed = page.locator("#submit-id")
    await annotate(page, [{ target: field, n: 2 }])
    await shoot(page, out(PARENTS, "mitra-pan.png"), [title, field, proceed], { top: 32, bottom: 40, margin: 24, left: 80 })
  },
}

const only = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: process.env.CHROME })
let failed = 0
for (const [name, run] of Object.entries(SHOTS)) {
  if (only.length && !only.includes(name)) continue
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2, userAgent: UA, locale: "en-IN" })
  const page = await ctx.newPage()
  try {
    await run(page)
  } catch (e) {
    failed++
    console.error(`${name}: failed: ${e.message.split("\n")[0]}`)
  }
  await ctx.close()
}
await browser.close()
process.exit(failed ? 1 : 0)
