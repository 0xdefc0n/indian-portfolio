// End-to-end check on staging in a real browser (M16, plan §16 "E2E"): sign up through the magic link (the test
// inbox), accept the notice, upload a statement, see the dashboard, download my data, delete the account. Then the
// dashboard of a second account at 360 px and 1280 px, in light and dark, with no page errors or sideways overflow.
//   node scripts/e2e-staging.ts https://staging.pocketfolio.in
// Synthetic data only (scripts/loadtest/cdsl-fixture.ts). Prints ok/FAIL lines. Needs STAGING_EMAIL_SINK_KEY in
// .dev.vars, and Playwright with a Chromium build: PLAYWRIGHT_DIR (a node_modules folder holding `playwright`) and
// CHROMIUM_PATH (default: the newest chrome-headless-shell in the Playwright cache).
import { readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { devVar } from '../test/helpers/private-pdfs.ts'
import { makeCdslStatement } from './loadtest/cdsl-fixture.ts'

const base = (process.argv[2] ?? '').replace(/\/$/, '')
if (!/^https:\/\/[^/]*staging[^/]*$/.test(base)) throw new Error('staging only: pass the staging base URL')
const sinkKey = devVar('STAGING_EMAIL_SINK_KEY')
if (!sinkKey) throw new Error('STAGING_EMAIL_SINK_KEY missing from .dev.vars')

const pwDir = process.env.PLAYWRIGHT_DIR ?? join(homedir(), '.npm/_npx/e41f203b7505f1fb/node_modules/')
// Playwright isn't a dependency of the repo (types included), so it's loaded untyped.
// oxlint-disable-next-line typescript/no-explicit-any
const { chromium } = createRequire(pwDir)('playwright') as { chromium: { launch(o: object): Promise<any> } }
function chromiumPath(): string {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  const dir = readdirSync(cache).filter((d) => d.startsWith('chromium_headless_shell-')).sort().at(-1)
  if (!dir) throw new Error('no chrome-headless-shell in the Playwright cache: set CHROMIUM_PATH')
  const sub = readdirSync(join(cache, dir)).find((d) => d.startsWith('chrome-headless-shell'))!
  return join(cache, dir, sub, 'chrome-headless-shell')
}

let failed = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && !ok ? ` (${detail})` : ''}`)
  if (!ok) failed++
  return ok
}

const sink = { 'x-email-sink-key': sinkKey }
async function magicLink(email: string): Promise<string> {
  const r = await fetch(`${base}/api/login/email`, { method: 'POST', headers: { ...sink, origin: base, 'content-type': 'application/json' }, body: JSON.stringify({ email }) })
  if (r.status !== 200) throw new Error(`login/email ${r.status}`)
  for (let i = 0; i < 60; i++) {
    await new Promise((ok) => setTimeout(ok, 1000))
    const s = await fetch(`${base}/api/test/email-sink?to=${encodeURIComponent(email)}`, { headers: sink })
    if (s.status === 200) return ((await s.json()) as { link: string }).link
  }
  throw new Error('no sign-in email in the sink')
}

const pan = 'ZZEPE2026E'
const dir = mkdtempSync(join(tmpdir(), 'pf-e2e-'))
const pdfPath = join(dir, 'statement.pdf')
writeFileSync(pdfPath, makeCdslStatement({ pan, holder: 'E2E TEST HOLDER', seed: 2026 }))

const browser = await chromium.launch({ executablePath: chromiumPath() })
try {
  // ── The journey (desktop, dark) ───────────────────────────────────────────────────────────────────────────────
  const email = `e2e-${Date.now()}@sink.pocketfolio.test`
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark', acceptDownloads: true })
  const page = await ctx.newPage()
  const errors: string[] = []
  page.on('pageerror', (e: Error) => errors.push(`${new URL(page.url()).pathname}: ${e.name}: ${String(e.message).slice(0, 60)}`))
  page.on('console', (m: { type(): string; text(): string }) => {
    if (m.type() === 'error' && /Content Security Policy|Refused to/i.test(m.text())) errors.push('csp')
  })

  await page.goto(await magicLink(email))
  await page.waitForURL((u: URL) => !u.pathname.startsWith('/login/verify'), { timeout: 30_000 })
  check('magic link signs in and leaves /login/verify', !page.url().includes('/login'), new URL(page.url()).pathname)

  await page.getByRole('checkbox').first().check()
  await page.getByRole('button', { name: 'I agree' }).click()
  await page.getByRole('button', { name: 'Add asset' }).first().waitFor({ timeout: 30_000 })
  check('consent accepted, the empty dashboard shows', true)

  // The upload API's answers (status and error code only), to explain a failure.
  const uploads: string[] = []
  page.on('response', async (r: { url(): string; status(): number; json(): Promise<{ code?: string }> }) => {
    if (!r.url().includes('/api/statements') && !r.url().includes('/api/jobs/')) return
    const code = r.status() >= 400 ? ((await r.json().catch(() => ({}))) as { code?: string }).code : ''
    uploads.push(`${new URL(r.url()).pathname.replace(/[0-9a-f-]{36}/, ':id')} ${r.status()}${code ? ` ${code}` : ''}`)
  })
  await page.getByRole('button', { name: 'Add asset' }).first().click()
  await page.getByText('Mutual funds', { exact: true }).click()
  await page.locator('input[type="file"]').setInputFiles(pdfPath)
  const pw = page.locator('#u-password')
  if (await pw.count()) await pw.fill(pan)
  await page.getByRole('button', { name: 'Add statement' }).click()
  // A new household's first statement with no password is refused with password_required (the app then shows the
  // password field): type the PAN, as a user would, and send again.
  const asked = await page.locator('#u-password').waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false)
  if (asked && !(await page.locator('#u-password').inputValue())) {
    check('first upload asks for the password', true)
    await page.locator('#u-password').fill(pan)
    await page.getByRole('button', { name: 'Add statement' }).click()
  }
  const added = await page.getByText(/Added to|New member added/).first().waitFor({ timeout: 120_000 }).then(() => true, () => false)
  if (!check('statement upload: added to a member', added, uploads.join(', '))) {
    await page.screenshot({ path: join(process.env.E2E_SHOTS ?? dir, 'upload-failed.png') })
  }
  await page.keyboard.press('Escape')

  await page.goto(`${base}/`)
  const fundShown = await page.getByText(/NIFTY 50|MIDCAP|FLEXI CAP|CORPORATE BOND/i).first().waitFor({ timeout: 120_000 }).then(() => true, () => false)
  check('dashboard renders the statement’s funds', fundShown)

  await page.goto(`${base}/settings`)
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60_000 }),
    page.getByRole('button', { name: 'Download my data' }).click(),
  ])
  const saved = join(dir, 'export.json')
  await download.saveAs(saved)
  const exported = JSON.parse((await import('node:fs')).readFileSync(saved, 'utf8')) as { format?: string }
  check('settings: Download my data gives the export file', exported.format === 'pocketfolio-export', String(exported.format))
  check('settings: Fair use panel shows', await page.getByText('Uploads today').isVisible())

  await page.getByRole('button', { name: 'Delete account' }).first().click()
  await page.getByRole('dialog').locator('input').fill('DELETE')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete account' }).click()
  await page.waitForURL(/\/login\?deleted=1/, { timeout: 60_000 })
  check('delete account lands on /login?deleted=1', true)
  const me = await page.request.get(`${base}/api/me`)
  check('the deleted account is signed out (401)', me.status() === 401, String(me.status()))
  check('no page errors or CSP violations during the journey', errors.length === 0, errors.join(','))
  await ctx.close()

  // ── Layouts: a second account's dashboard at 360 / 1280 px, light and dark ─────────────────────────────────────
  const email2 = `e2e-view-${Date.now()}@sink.pocketfolio.test`
  const viewCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
  const v = await viewCtx.newPage()
  await v.goto(await magicLink(email2))
  await v.waitForURL((u: URL) => !u.pathname.startsWith('/login/verify'), { timeout: 30_000 })
  await v.getByRole('checkbox').first().check()
  await v.getByRole('button', { name: 'I agree' }).click()
  await v.getByRole('button', { name: 'Add asset' }).first().waitFor({ timeout: 30_000 })
  const cookies = await viewCtx.cookies()
  for (const width of [360, 1280]) {
    for (const scheme of ['light', 'dark'] as const) {
      const c = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme })
      await c.addCookies(cookies)
      const p = await c.newPage()
      const errs: string[] = []
      p.on('pageerror', (e: Error) => errs.push(e.name))
      for (const path of ['/', '/settings']) {
        await p.goto(`${base}${path}`, { waitUntil: 'networkidle' })
        await p.waitForTimeout(800)
        // Runs in the page: passed as text, since this file is type-checked without the DOM library.
        const overflow: number = await p.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check(`${path} at ${width} px, ${scheme}: no errors, no sideways overflow`, errs.length === 0 && overflow <= 1, `errors ${errs.length}, overflow ${overflow}px`)
      }
      await c.close()
    }
  }
  // Clean up the second account through the app's own delete route.
  const del = await v.request.delete(`${base}/api/account`, { data: { confirm: 'DELETE' }, headers: { origin: base } })
  check('second account deleted', del.status() === 200, String(del.status()))
  await viewCtx.close()
} finally {
  await browser.close()
  rmSync(dir, { recursive: true, force: true })
}
console.log(failed ? `${failed} FAILED` : 'all ok')
process.exit(failed ? 1 : 0)
