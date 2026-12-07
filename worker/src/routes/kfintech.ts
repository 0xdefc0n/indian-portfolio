// /api/kfintech (D9, revised): ask KFintech to email a Detailed CAS, from inside the app (lib/kfintech.ts).
//   POST /api/kfintech/captcha   → { token, image }  a fresh KFintech session and its CAPTCHA, for the user to read
//   POST /api/kfintech/request   → { mode: 'sent', password } after KFintech accepted the form
//                                  { mode: 'manual', password, form_url, cams_form_url } when manual: true, or the relay
//                                  is off (KFintech's page, or CAMS's for the same statement)
// The body is the folio email and the period only: no PAN (optional on KFintech's form) and no password (we make
// one). The household's request password is kept sealed for 30 days, so the statement opens by itself.
import { Hono } from 'hono'
import { auditStatement } from '../lib/audit'
import { ApiError } from '../lib/errors'
import {
  CAMS_FORM_URL, EARLIEST_DATE, generatePassword, KFIN_FORM_URL, KfinUnavailable, openSession, REQUEST_PENDING_KEY, sealSession, startSession,
  submitRequest, todayIst, validPassword,
} from '../lib/kfintech'
import {
  assertBreakerClosed, assertGlobalSlot, assertNoCooldown, EMAIL_SUBMITS_PER_DAY, emailSubject, noteFailure, startCooldown,
} from '../lib/kfintech-guard'
import { kfintechCaptchaQuota, kfintechRequestQuota } from '../lib/limits'
import { fieldKey } from '../lib/members'
import { quotaCounts, type QuotaSpec, secondsLeft, takeQuota } from '../lib/quota'
import { tenant, type Tenant } from '../lib/tenant'
import { requireSession } from '../middleware/session'
import type { AppBindings, AppEnv } from '../types'

export const kfintechRoutes = new Hono<AppBindings>()
const signedIn = requireSession()

/** The request password lasts as long as a statement takes to arrive and be added (plan §6). */
const PENDING_TTL_MS = 30 * 86_400_000
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
// KFintech's field takes 50 characters; a light shape check (KFintech checks the address against the folios).
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/

export const relayOn = (env: Pick<AppEnv, 'KFINTECH_RELAY'>) => env.KFINTECH_RELAY === 'on'

async function quotaOrThrow(env: AppEnv, specs: Parameters<typeof takeQuota>[1], code: string) {
  const q = await takeQuota(env, specs)
  if (!q.ok) throw new ApiError(429, code, { retry_after: q.retryAfter })
}

kfintechRoutes.post('/kfintech/captcha', signedIn, async (c) => {
  if (!relayOn(c.env)) throw new ApiError(404, 'not_found')
  const t = tenant(c)
  // Cheapest first, and nothing reaches KFintech while it's failing or this household just asked (lib/kfintech-guard.ts).
  await assertBreakerClosed(c.env)
  await assertNoCooldown(c.env, t.householdId, null)
  await quotaOrThrow(c.env, [kfintechCaptchaQuota(t.householdId)], 'kfintech_limit')
  await assertGlobalSlot(c.env, 'captcha')
  const started = Date.now()
  try {
    const { jar, image, type } = await startSession()
    const token = await sealSession(await t.vault(), jar)
    console.log('kfintech_captcha', { ok: true, ms: Date.now() - started })
    c.header('Cache-Control', 'private, no-store')
    return c.json({ token, image: `data:${type};base64,${btoa(String.fromCharCode(...image))}` })
  } catch (err) {
    if (err instanceof KfinUnavailable) {
      console.log('kfintech_captcha', { ok: false, reason: err.reason, ms: Date.now() - started })
      await noteFailure(c.env, err.reason)
    }
    throw err
  }
})

type Body = { email?: unknown; from_date?: unknown; to_date?: unknown; captcha?: unknown; token?: unknown; manual?: unknown }

/** Checked input, or a 400 naming the first bad field. Never echoes the values. */
function readBody(b: Body | null, now: number) {
  if (!b || typeof b !== 'object') throw new ApiError(400, 'bad_request')
  const email = typeof b.email === 'string' ? b.email.trim() : ''
  if (email.length > 50 || !EMAIL_RE.test(email)) throw new ApiError(400, 'invalid_email')
  const from = typeof b.from_date === 'string' ? b.from_date : ''
  const to = typeof b.to_date === 'string' ? b.to_date : ''
  const okDate = (d: string) => ISO_DATE.test(d) && !Number.isNaN(Date.parse(d)) && d >= EARLIEST_DATE && d <= todayIst(now)
  if (!okDate(from) || !okDate(to) || from >= to) throw new ApiError(400, 'invalid_dates')
  return { email, from, to, manual: b.manual === true }
}

/**
 * The household's request password: the one still pending (so statements asked for days apart open with the same
 * one), else a new one. Stored (sealed) before KFintech is asked, so it's never lost; each request keeps it 30 days.
 */
async function requestPassword(t: Tenant, now: number): Promise<string> {
  const vault = await t.vault()
  const key = fieldKey.pendingPassword(REQUEST_PENDING_KEY)
  const row = await t.env.DB.prepare('SELECT password_enc FROM pending_statement_password WHERE household_id = ?1 AND pan_hmac = ?2 AND expires_at > ?3')
    .bind(t.householdId, REQUEST_PENDING_KEY, now)
    .first<{ password_enc: ArrayBuffer }>()
  let password = row ? await vault.openText(key, row.password_enc).catch(() => '') : ''
  if (!validPassword(password)) password = generatePassword()
  await t.env.DB.prepare(
    `INSERT INTO pending_statement_password (household_id, pan_hmac, password_enc, expires_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (household_id, pan_hmac) DO UPDATE SET password_enc = excluded.password_enc, expires_at = excluded.expires_at`,
  ).bind(t.householdId, REQUEST_PENDING_KEY, await vault.sealText(key, password), now + PENDING_TTL_MS).run()
  return password
}

kfintechRoutes.post('/kfintech/request', signedIn, async (c) => {
  const now = Date.now()
  const t = tenant(c)
  const body = await c.req.json<Body>().catch(() => null)
  const input = readBody(body, now)

  if (input.manual || !relayOn(c.env)) {
    const password = await requestPassword(t, now)
    c.header('Cache-Control', 'private, no-store')
    return c.json({ mode: 'manual', password, form_url: KFIN_FORM_URL, cams_form_url: CAMS_FORM_URL })
  }

  const captcha = typeof body?.captcha === 'string' ? body.captcha.trim() : ''
  if (!/^[A-Za-z0-9]{3,6}$/.test(captcha)) throw new ApiError(400, 'captcha_required')
  const jar = await openSession(await t.vault(), body?.token, now)
  await assertBreakerClosed(c.env, now)
  await assertNoCooldown(c.env, t.householdId, input.email, now)
  // The per-address cap spans households, so it's checked here but only counted once KFintech has read the form
  // (not for a mistyped CAPTCHA): nobody can lock a family's address out with bad CAPTCHAs (security review).
  const emailCap: QuotaSpec = { subject: await emailSubject(c.env, input.email), metric: 'kfin_email', period: 'day', limit: EMAIL_SUBMITS_PER_DAY }
  if ((await quotaCounts(c.env, [emailCap], now))[0]! >= EMAIL_SUBMITS_PER_DAY) throw new ApiError(429, 'kfintech_limit', { retry_after: secondsLeft('day', now) })
  await quotaOrThrow(c.env, [kfintechRequestQuota(t.householdId)], 'kfintech_limit')
  await assertGlobalSlot(c.env, 'submit', now)

  const password = await requestPassword(t, now)
  let outcome
  try {
    outcome = await submitRequest(jar, { email: input.email, from: input.from, to: input.to, password, captcha }, now)
  } catch (err) {
    if (err instanceof KfinUnavailable) {
      console.log('kfintech_request', { outcome: 'unavailable', reason: err.reason, ms: Date.now() - now })
      await noteFailure(c.env, err.reason)
    }
    throw err
  }
  console.log('kfintech_request', { outcome, ms: Date.now() - now }) // the outcome only: no email or dates
  if (outcome !== 'captcha_wrong') await takeQuota(c.env, [emailCap], now).catch(() => undefined)
  if (outcome === 'captcha_wrong') throw new ApiError(400, 'captcha_wrong')
  if (outcome === 'no_investments') throw new ApiError(422, 'no_investments')
  if (outcome === 'refused') {
    await noteFailure(c.env, 'refused', Date.now(), t.householdId) // one household counts once toward the breaker
    throw new ApiError(502, 'kfintech_refused')
  }
  await startCooldown(c.env, t.householdId, input.email, now)
  await (await auditStatement(c, 'statement_requested')).run()
  c.header('Cache-Control', 'private, no-store')
  return c.json({ mode: 'sent', password })
})
