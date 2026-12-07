// KFintech statement request relay (D9 revised, src/lib/kfintech.ts, src/routes/kfintech.ts). KFintech is mocked:
// the mock checks the cookies and form fields the real page sends, and answers like the real page's handler expects.
// All values synthetic (an example.com address).
import { env } from 'cloudflare:test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fieldKey } from '../src/lib/members'
import {
  CAMS_FORM_URL, EARLIEST_DATE, formBody, generatePassword, KFIN_CAPTCHA_URL, KFIN_FORM_URL,
  mergeCookies, readOutcome, REQUEST_PENDING_KEY, sealSession, SESSION_TTL_MS, validPassword,
} from '../src/lib/kfintech'
import { LIMITS } from '../src/lib/limits'
import { assertGlobalSlot, COOLDOWN_S, EMAIL_SUBMITS_PER_DAY, FAIL_MAX, GLOBAL_SUBMITS_PER_MIN } from '../src/lib/kfintech-guard'
import { quotaWindow } from '../src/lib/quota'
import { call, callWith } from './helpers/auth'
import { type Household, newHousehold } from './helpers/tenant'

vi.setConfig({ testTimeout: 30_000 })

const EMAIL = 'nobody@example.com'
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9])

type Kfin = { answer: string; posts: { body: URLSearchParams; cookie: string | null; xrw: string | null }[]; captchaCookie: string | null; down: boolean }
let kfin: Kfin

beforeEach(async () => {
  // Each test starts with no cooldowns, failures or per-email counts (lib/kfintech-guard.ts): they share an address.
  await env.DB.batch([env.DB.prepare('DELETE FROM rate_limit'), env.DB.prepare("DELETE FROM quota WHERE metric = 'kfin_email'")])
  kfin = { answer: JSON.stringify({ Dtinformation: [{ Error_Code: '0' }] }), posts: [], captchaCookie: null, down: false }
  const guard = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.startsWith('https://mfs.kfintech.com/')) return guard(input, init)
    if (kfin.down) throw new DOMException('timed out', 'TimeoutError')
    const headers = new Headers(init?.headers)
    if (url === KFIN_FORM_URL && (init?.method ?? 'GET') === 'GET') {
      const h = new Headers({ 'content-type': 'text/html' })
      h.append('set-cookie', 'KfintechInveSsionId=sess1; path=/; secure; HttpOnly')
      h.append('set-cookie', 'TS0155c353=fw1; Path=/; Secure')
      return new Response('<html>form</html>', { headers: h })
    }
    if (url === KFIN_CAPTCHA_URL) {
      kfin.captchaCookie = headers.get('cookie')
      const h = new Headers({ 'content-type': 'image/jpeg' })
      h.append('set-cookie', 'TS0155c353=fw2; Path=/; Secure') // the firewall rotates its cookie
      return new Response(JPEG, { headers: h })
    }
    if (url === KFIN_FORM_URL && init?.method === 'POST') {
      kfin.posts.push({ body: new URLSearchParams(String(init.body)), cookie: headers.get('cookie'), xrw: headers.get('x-requested-with') })
      return new Response(kfin.answer, { headers: { 'content-type': 'application/json' } })
    }
    return new Response('not found', { status: 404 })
  })
})
afterEach(() => vi.restoreAllMocks())

const post = (h: Household, path: string, body?: unknown) => call(path, { jar: h.jar, method: 'POST', body })
const form = (over: Record<string, unknown> = {}) => ({ email: EMAIL, from_date: EARLIEST_DATE, to_date: '2026-11-30', ...over })

async function captcha(h: Household) {
  const res = await post(h, '/api/kfintech/captcha')
  expect(res.status).toBe(200)
  return res.json<{ token: string; image: string }>()
}

async function pendingFor(h: Household) {
  const rows = await env.DB.prepare('SELECT pan_hmac, password_enc, expires_at FROM pending_statement_password WHERE household_id = ?1').bind(h.householdId).all<{ pan_hmac: string; password_enc: ArrayBuffer; expires_at: number }>()
  expect(rows.results.length).toBeLessThanOrEqual(1) // one request password per household
  const row = rows.results[0]
  if (!row) return null
  expect(row.pan_hmac).toBe(REQUEST_PENDING_KEY)
  return { password: await (await h.tenant.vault()).openText(fieldKey.pendingPassword(REQUEST_PENDING_KEY), row.password_enc), expires_at: row.expires_at }
}

describe('lib/kfintech', () => {
  it('builds the body KFintech’s page posts (Detailed, specific period, dd/mm/yyyy)', () => {
    const now = Date.parse('2026-12-07T06:00:00Z')
    const body = formBody({ email: EMAIL, from: '2000-01-01', to: '2026-12-07', password: 'Xy7#abcd', captcha: 'ab12c' }, now)
    // The field list and order seen in the browser on 2026-12-07 (fake values).
    expect(body.toString()).toBe(
      'defaultExampleRadios=Details&defaultExampleRadios1=SpecificYear&Zerobalfolio=N&hiddenFromDate=01%2F04%2F2026&Fromdate=01%2F01%2F2000' +
        '&hiddenToDate=07%2F12%2F2026&Todate=07%2F12%2F2026&EmailId=nobody%40example.com&PAN=&Password=Xy7%23abcd&confirmPwd=Xy7%23abcd' +
        '&Captcha=ab12c&hdnSessionEmail=',
    )
    // Before April, the financial year started the year before.
    expect(formBody({ email: EMAIL, from: '2000-01-01', to: '2026-02-01', password: 'x', captcha: 'x' }, Date.parse('2026-02-10T06:00:00Z')).get('hiddenFromDate')).toBe('01/04/2025')
  })

  it('reads KFintech’s answers as its page does', () => {
    expect(readOutcome(JSON.stringify({ Dtinformation: [{ Error_Code: '0' }] }))).toBe('sent')
    expect(readOutcome(JSON.stringify(JSON.stringify({ Dtinformation: [{ Error_Code: 0 }] })))).toBe('sent') // a JSON string of JSON
    expect(readOutcome('-3')).toBe('captcha_wrong')
    expect(readOutcome(JSON.stringify({ Dtinformation: [{ Error_Code: '400' }] }))).toBe('captcha_wrong')
    expect(readOutcome('-100')).toBe('no_investments')
    expect(readOutcome(JSON.stringify({ status: 'error' }))).toBe('refused')
    expect(readOutcome(JSON.stringify({ Dtinformation: [{ Error_Code: '17' }] }))).toBe('refused')
    expect(readOutcome('<html>maintenance</html>')).toBe('refused')
  })

  it('generates passwords both KFintech and CAMS accept, and applies their rules to typed ones', () => {
    for (let i = 0; i < 200; i++) expect(validPassword(generatePassword())).toBe(true)
    expect(validPassword('Xy7#abcd')).toBe(true)
    expect(validPassword('Xy7#abcdefghi')).toBe(false) // 13: over the form's maxlength of 12
    expect(validPassword('xy7#abcd')).toBe(false) // no capital
    expect(validPassword('Xy7aabcd')).toBe(false) // no special
    expect(validPassword('Xy7# bcd')).toBe(false) // space
    expect(validPassword('Xy7%abcd')).toBe(false) // KFintech takes %, but CAMS wants one of @ # $ * _
    expect(validPassword('Xy7%ab_d')).toBe(true)
    expect(validPassword('Xy7_ab~d')).toBe(false) // ~ isn't one KFintech accepts
  })

  it('keeps cookies across responses and drops expired ones', () => {
    const h = new Headers()
    h.append('set-cookie', 'a=1; path=/')
    h.append('set-cookie', 'b=2; path=/')
    const jar = mergeCookies({}, new Response(null, { headers: h }))
    const h2 = new Headers()
    h2.append('set-cookie', 'a=3; path=/')
    h2.append('set-cookie', 'b=; expires=Thu, 01 Jan 1970 00:00:00 GMT')
    expect(mergeCookies(jar, new Response(null, { headers: h2 }))).toEqual({ a: '3' })
  })
})

describe('/api/kfintech', () => {
  it('relays the CAPTCHA, submits the form in the same KFintech session, and keeps the password for the upload', async () => {
    const h = await newHousehold('kfin')
    const { token, image } = await captcha(h)
    expect(image).toMatch(/^data:image\/jpeg;base64,/)
    expect(kfin.captchaCookie).toBe('KfintechInveSsionId=sess1; TS0155c353=fw1')

    const res = await post(h, '/api/kfintech/request', { ...form(), token, captcha: 'ab12c' })
    expect(res.status).toBe(200)
    const out = await res.json<{ mode: string; password: string }>()
    expect(out.mode).toBe('sent')
    expect(validPassword(out.password)).toBe(true)

    const sent = kfin.posts[0]!
    expect(sent.cookie).toBe('KfintechInveSsionId=sess1; TS0155c353=fw2') // the cookie the CAPTCHA response rotated
    expect(sent.xrw).toBe('XMLHttpRequest')
    expect(sent.body.get('PAN')).toBe('') // optional on KFintech's form; we don't ask for it
    expect(sent.body.get('EmailId')).toBe(EMAIL)
    expect(sent.body.get('Fromdate')).toBe('01/01/1970')
    expect(sent.body.get('Todate')).toBe('30/11/2026')
    expect(sent.body.get('Password')).toBe(out.password)
    expect(sent.body.get('confirmPwd')).toBe(out.password)
    expect(sent.body.get('Captcha')).toBe('ab12c')
    expect(sent.body.get('defaultExampleRadios')).toBe('Details')

    const pending = await pendingFor(h)
    expect(pending?.password).toBe(out.password)
    expect(pending!.expires_at).toBeGreaterThan(Date.now() + 29 * 86_400_000)
    const audit = await env.DB.prepare("SELECT COUNT(*) AS n FROM audit_event WHERE household_id = ?1 AND event = 'statement_requested'").bind(h.householdId).first<{ n: number }>()
    expect(audit?.n).toBe(1)

    // KFintech takes 5–10 minutes: asking again straight away is a "wait", before any KFintech call.
    const calls = kfin.posts.length
    const soon = await post(h, '/api/kfintech/captcha')
    expect(soon.status).toBe(429)
    expect(await soon.json()).toMatchObject({ code: 'kfintech_wait' })
    expect(Number(soon.headers.get('retry-after'))).toBeGreaterThan(9 * 60)
    expect(kfin.posts).toHaveLength(calls)

    // Later (say for another family member's email) it reuses the household's password, so every statement asked for
    // this month opens by itself.
    await env.DB.prepare('DELETE FROM rate_limit').run()
    const again = await post(h, '/api/kfintech/request', { ...form({ email: 'other@example.com' }), token: (await captcha(h)).token, captcha: 'zz9zz' })
    expect((await again.json<{ password: string }>()).password).toBe(out.password)
  })

  it('ignores a PAN or password in the body: KFintech gets no PAN, and the password is always ours', async () => {
    const h = await newHousehold('kfin')
    const { token } = await captcha(h)
    const res = await post(h, '/api/kfintech/request', { ...form({ pan: 'ABCPZ1234Q', password: 'Pq4@wxyz' }), token, captcha: 'ab12c' })
    const out = await res.json<{ password: string }>()
    expect(out.password).not.toBe('Pq4@wxyz')
    expect(kfin.posts[0]!.body.get('PAN')).toBe('')
    expect((await pendingFor(h))?.password).toBe(out.password)
  })

  it('maps KFintech’s refusals to safe codes', async () => {
    const h = await newHousehold('kfin')
    const cases: [string, number, string][] = [
      ['-3', 400, 'captcha_wrong'],
      ['-100', 422, 'no_investments'],
      [JSON.stringify({ status: 'error' }), 502, 'kfintech_refused'],
      ['x'.repeat(20_000), 502, 'kfintech_refused'], // an answer far bigger than any KFintech sends: not read
    ]
    for (const [answer, status, code] of cases) {
      kfin.answer = answer
      const res = await post(h, '/api/kfintech/request', { ...form(), token: (await captcha(h)).token, captcha: 'ab12c' })
      expect([res.status, (await res.json<{ code: string }>()).code]).toEqual([status, code])
    }
    kfin.down = true
    const down = await post(h, '/api/kfintech/captcha')
    expect([down.status, (await down.json<{ code: string }>()).code]).toEqual([502, 'kfintech_unavailable'])
  })

  it('checks the input before asking KFintech', async () => {
    const h = await newHousehold('kfin')
    const { token } = await captcha(h)
    const cases: [Record<string, unknown>, string][] = [
      [{ email: 'not-an-email' }, 'invalid_email'],
      [{ from_date: '2026-11-30', to_date: '2026-11-01' }, 'invalid_dates'],
      [{ to_date: '2999-01-01' }, 'invalid_dates'],
      [{ from_date: '1969-12-31' }, 'invalid_dates'],
      [{ captcha: '' }, 'captcha_required'],
      [{ token: 'nonsense-token-value-xx' }, 'captcha_expired'],
    ]
    for (const [over, code] of cases) {
      const res = await post(h, '/api/kfintech/request', { token, captcha: 'ab12c', ...form(over) })
      expect([res.status, (await res.json<{ code: string }>()).code]).toEqual([400, code])
    }
    expect(kfin.posts).toHaveLength(0)
  })

  it('refuses another household’s token and an expired one', async () => {
    const a = await newHousehold('kfin')
    const b = await newHousehold('kfin')
    const { token } = await captcha(a)
    const res = await post(b, '/api/kfintech/request', { ...form(), token, captcha: 'ab12c' })
    expect((await res.json<{ code: string }>()).code).toBe('captcha_expired')
    const old = await sealSession(await a.tenant.vault(), { s: '1' }, Date.now() - SESSION_TTL_MS - 1000)
    const res2 = await post(a, '/api/kfintech/request', { ...form(), token: old, captcha: 'ab12c' })
    expect((await res2.json<{ code: string }>()).code).toBe('captcha_expired')
    expect(kfin.posts).toHaveLength(0)
  })

  it('limits submissions per household per day', async () => {
    const h = await newHousehold('kfin')
    await env.DB.prepare("INSERT INTO quota (subject, metric, window, count) VALUES (?1, 'kfin_request', ?2, ?3)")
      .bind(`household:${h.householdId}`, quotaWindow('day'), LIMITS.kfintechRequestsPerDay)
      .run()
    const res = await post(h, '/api/kfintech/request', { ...form(), token: (await captcha(h)).token, captcha: 'ab12c' })
    expect(res.status).toBe(429)
    expect((await res.json<{ code: string }>()).code).toBe('kfintech_limit')
    expect(kfin.posts).toHaveLength(0)
  })

  it('gives the guided manual steps when asked, or when the relay is off', async () => {
    const h = await newHousehold('kfin')
    const res = await post(h, '/api/kfintech/request', { ...form(), manual: true })
    const out = await res.json<{ mode: string; password: string; form_url: string; cams_form_url: string }>()
    expect(out).toMatchObject({ mode: 'manual', form_url: KFIN_FORM_URL, cams_form_url: CAMS_FORM_URL })
    expect((await pendingFor(h))?.password).toBe(out.password)

    const off = { ...env, KFINTECH_RELAY: 'off' } as typeof env
    expect((await callWith(off, '/api/kfintech/captcha', { jar: h.jar, method: 'POST' })).status).toBe(404)
    const viaOff = await callWith(off, '/api/kfintech/request', { jar: h.jar, method: 'POST', body: form() })
    expect((await viaOff.json<{ mode: string }>()).mode).toBe('manual')
    const config = await callWith(off, '/api/config')
    expect((await config.json<{ features: { kfintech_auto: boolean } }>()).features.kfintech_auto).toBe(false)
    expect(kfin.posts).toHaveLength(0)
  })

  it('makes an address wait after a request, across households too', async () => {
    const a = await newHousehold('kfin')
    const b = await newHousehold('kfin')
    expect((await post(a, '/api/kfintech/request', { ...form(), token: (await captcha(a)).token, captcha: 'ab12c' })).status).toBe(200)
    // Another household asking for the same address: refused before KFintech, so nobody can flood an inbox.
    const res = await post(b, '/api/kfintech/request', { ...form(), token: (await captcha(b)).token, captcha: 'ab12c' })
    expect([res.status, (await res.json<{ code: string }>()).code]).toEqual([429, 'kfintech_wait'])
    expect(Number(res.headers.get('retry-after'))).toBeLessThanOrEqual(COOLDOWN_S)
    expect(kfin.posts).toHaveLength(1)
  })

  it('caps the forms sent for one address per day; a wrong CAPTCHA doesn’t count', async () => {
    const h = await newHousehold('kfin')
    kfin.answer = '-3' // wrong CAPTCHA: not counted, so bad CAPTCHAs can't lock an address out
    for (let i = 0; i < 3; i++) {
      expect((await post(h, '/api/kfintech/request', { ...form(), token: (await captcha(h)).token, captcha: 'ab12c' })).status).toBe(400)
    }
    kfin.answer = '-100' // read by KFintech (no funds for it): counted, and no cooldown starts
    for (let i = 0; i < EMAIL_SUBMITS_PER_DAY; i++) {
      const r = await post(h, '/api/kfintech/request', { ...form(), token: (await captcha(h)).token, captcha: 'ab12c' })
      expect(r.status).toBe(422)
    }
    const over = await post(h, '/api/kfintech/request', { ...form(), token: (await captcha(h)).token, captcha: 'ab12c' })
    expect([over.status, (await over.json<{ code: string }>()).code]).toEqual([429, 'kfintech_limit'])
    expect(kfin.posts).toHaveLength(3 + EMAIL_SUBMITS_PER_DAY) // within the household's own 10 a day
  })

  it('caps every user together per minute', async () => {
    const now = Date.now()
    for (let i = 0; i < GLOBAL_SUBMITS_PER_MIN; i++) await assertGlobalSlot(env, 'submit', now)
    await expect(assertGlobalSlot(env, 'submit', now)).rejects.toMatchObject({ status: 503, code: 'kfintech_busy' })
  })

  it('counts one household’s refusals once toward the pause, so one account can’t pause it for everyone', async () => {
    const h = await newHousehold('kfin')
    kfin.answer = JSON.stringify({ status: 'error' })
    for (let i = 0; i < FAIL_MAX + 1; i++) {
      const body = { ...form({ email: `r${i}@example.com` }), token: (await captcha(h)).token, captcha: 'ab12c' }
      expect((await post(h, '/api/kfintech/request', body)).status).toBe(502)
    }
    expect((await post(h, '/api/kfintech/captcha')).status).toBe(200) // still open for business
  })

  it('stops calling KFintech after repeated failures, and gives the manual steps', async () => {
    const h = await newHousehold('kfin')
    kfin.down = true
    for (let i = 0; i < FAIL_MAX; i++) expect((await post(h, '/api/kfintech/captcha')).status).toBe(502)
    kfin.down = false
    const seen = vi.mocked(globalThis.fetch).mock.calls.length
    const paused = await post(h, '/api/kfintech/captcha')
    expect([paused.status, (await paused.json<{ code: string }>()).code]).toEqual([503, 'kfintech_unavailable'])
    expect(vi.mocked(globalThis.fetch).mock.calls.length).toBe(seen) // KFintech wasn't called
    // The manual steps still work.
    expect((await (await post(h, '/api/kfintech/request', { ...form(), manual: true })).json<{ mode: string }>()).mode).toBe('manual')
  })

  it('needs a session', async () => {
    expect((await call('/api/kfintech/captcha', { method: 'POST' })).status).toBe(401)
  })
})
