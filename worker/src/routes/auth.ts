// Sign-in routes (plan §7.1, §7.3, §13A.5).
import { Hono } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { createAuth, type LoginCapture } from '../auth'
import { hmacHex, safeEqual } from '../lib/crypto'
import { allowedForLogin } from '../lib/disposable'
import { isSinkAddress, LOGIN_EXPIRY_MINUTES, otpNonceIdentifier, sinkEnabled, sinkKeyValid, takeSink, type EmailJob } from '../lib/email'
import { consume } from '../lib/rate-limit'
import { verifyTurnstile } from '../lib/turnstile'
import type { AppBindings } from '../types'

export const authRoutes = new Hono<AppBindings>()

// Better Auth endpoints the app uses. Everything else under /api/auth is a 404. In particular, the plugins' own email
// endpoints (/sign-in/magic-link, /email-otp/send-verification-otp) aren't routed: every sign-in email goes through
// /api/login/email below (Turnstile, per-address limit, one email holding both the link and the code). The device
// plugin's endpoints are reached through /api/login/qr* and /api/link* (routes/devices.ts), and sessions are listed
// and ended through /api/devices: Better Auth's list-sessions would hand every session token to the page (M13).
const ALLOWED = new Set([
  'GET /get-session',
  'POST /sign-out',
  'POST /sign-in/social', // Google: returns the consent-screen URL
  'GET /callback/google',
  'GET /magic-link/verify',
  'POST /sign-in/email-otp',
  'GET /error', // where Better Auth sends OAuth failures without an errorCallbackURL
])

authRoutes.all('/auth/*', async (c) => {
  const path = new URL(c.req.url).pathname.replace(/^\/api\/auth/, '').replace(/\/+$/, '')
  const route = `${c.req.method} ${path}`
  if (!ALLOWED.has(route)) return c.json({ ok: false, code: 'not_found' }, 404)
  // Security audit F-07: a magic link is used only by the app's own /login/verify page (a same-origin navigation after
  // the user presses Continue). A link straight to this endpoint from another site or app can't sign anyone in.
  // Browsers always send Sec-Fetch-Site; scripts (the staging smoke tests) don't, and they hold the token anyway.
  if (route === 'GET /magic-link/verify') {
    const site = c.req.header('sec-fetch-site')
    if (site && site !== 'same-origin') return c.redirect(`${c.env.APP_URL}/login?error=link`, 302)
  }
  // Security audit F-08: only the browser that asked for the code may try it, so nobody else can spend its 3 tries.
  let otpEmail = ''
  if (route === 'POST /sign-in/email-otp') {
    const body = await c.req.raw.clone().json<{ email?: unknown }>().catch(() => ({}) as { email?: unknown })
    const email = (otpEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '')
    // Staging/test sink addresses can't receive real email: the automated tests sign them in without the cookie.
    const sinkTest = sinkEnabled(c.env) && isSinkAddress(email)
    if (!sinkTest && !(await otpNonceValid(c.env, email, getCookie(c, OTP_NONCE_COOKIE)))) {
      return c.json({ ok: false, code: 'otp_other_browser' }, 400)
    }
  }
  // The staging load test signs thousands of synthetic users in from one machine: its sink key lifts the per-IP limits.
  const loadTest = sinkKeyValid(c.env, c.req.header('x-email-sink-key'))
  const res = await createAuth(c.env, undefined, { ipLimits: !loadTest }).handler(c.req.raw)
  // Signed in with the code: its browser nonce has done its job.
  if (route === 'POST /sign-in/email-otp' && res.ok && otpEmail) {
    await c.env.DB.prepare('DELETE FROM verification WHERE identifier = ?1').bind(await otpNonceIdentifier(c.env.BETTER_AUTH_SECRET, otpEmail)).run()
    // The session lives in the HttpOnly cookies; the raw session token Better Auth puts in the JSON body is dropped,
    // so it never reaches the page's JavaScript (security audit hardening #57).
    await res.body?.cancel()
    const out = new Response(JSON.stringify({ ok: true }), { status: res.status, headers: res.headers })
    out.headers.set('content-type', 'application/json')
    out.headers.delete('content-length')
    out.headers.append('Set-Cookie', `${OTP_NONCE_COOKIE}=; Path=${OTP_NONCE_PATH}; Max-Age=0; HttpOnly; SameSite=Strict${c.env.APP_URL.startsWith('https://') ? '; Secure' : ''}`)
    return out
  }
  return res
})

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/
// Per address and asking IP: enough for "resend" a few times. Someone else asking for your address from elsewhere has
// their own allowance, so they can't use up yours (security audit F-08). Per address overall: still not enough to
// flood an inbox. Per IP is generous because Indian mobile carriers put many users behind one address (CGNAT);
// Turnstile is the bot defence.
const PER_EMAIL_IP = { window: 3600, max: 5 }
const PER_EMAIL = { window: 3600, max: 15 }
const PER_IP = { window: 3600, max: 60 }

/**
 * Security audit F-08: the browser that asked for a sign-in code gets a random nonce in an HttpOnly, SameSite=Strict
 * cookie, sent only to the code check. Its HMAC is stored for the address (one per address: a new email replaces it).
 * A code check without the current nonce is refused before Better Auth runs, so it never uses up one of the 3 tries.
 * The verification row's identifier and value are HMACs: no address and nothing usable is stored.
 */
export const OTP_NONCE_COOKIE = 'pf_otp_nonce'
const OTP_NONCE_PATH = '/api/auth/sign-in/email-otp'

async function issueOtpNonce(env: Env, email: string): Promise<string> {
  const nonce = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const identifier = await otpNonceIdentifier(env.BETTER_AUTH_SECRET, email)
  const now = new Date()
  const expires = new Date(now.getTime() + LOGIN_EXPIRY_MINUTES * 60_000)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM verification WHERE identifier = ?1').bind(identifier),
    env.DB.prepare('INSERT INTO verification (id, identifier, value, "expiresAt", "createdAt", "updatedAt") VALUES (?1, ?2, ?3, ?4, ?5, ?5)').bind(
      crypto.randomUUID(),
      identifier,
      await hmacHex(env.BETTER_AUTH_SECRET, `otp-nonce:${nonce}`),
      expires.toISOString(),
      now.toISOString(),
    ),
  ])
  return nonce
}

async function otpNonceValid(env: Env, email: string, nonce: string | undefined): Promise<boolean> {
  if (!email || !nonce || !/^[0-9a-f]{64}$/.test(nonce)) return false
  const row = await env.DB.prepare('SELECT value, "expiresAt" AS expires FROM verification WHERE identifier = ?1')
    .bind(await otpNonceIdentifier(env.BETTER_AUTH_SECRET, email))
    .first<{ value: string; expires: string }>()
  if (!row || new Date(row.expires).getTime() < Date.now()) return false
  return safeEqual(row.value, await hmacHex(env.BETTER_AUTH_SECRET, `otp-nonce:${nonce}`))
}

// One sign-in email holding both a magic link and a 6-digit code. Always the same answer whether or not the
// account exists (signup and sign-in are the same flow), so it reveals nothing about who has an account.
authRoutes.post('/login/email', async (c) => {
  const body = await c.req.json<{ email?: unknown; turnstile_token?: unknown }>().catch(() => ({}) as Record<string, unknown>)
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!EMAIL_RE.test(email) || email.length > 254) return c.json({ ok: false, code: 'invalid_email' }, 400)

  // Before Turnstile, so the user's token isn't spent and they can retry with another address at once (§21.7).
  // Existing users on a listed domain still sign in. The log carries the outcome code only: no address, no domain.
  if (!(await allowedForLogin(c.env.DB, email))) {
    console.log('login_email_refused', 'disposable_email')
    return c.json({ ok: false, code: 'disposable_email' }, 400)
  }

  const ip = c.req.header('cf-connecting-ip') ?? null
  // Automated staging tests: a sink address with the sink key skips Turnstile. Production has no sink key.
  const testBypass = isSinkAddress(email) && sinkKeyValid(c.env, c.req.header('x-email-sink-key'))
  if (!testBypass && !(await verifyTurnstile(c.env.TURNSTILE_SECRET, String(body.turnstile_token ?? ''), ip))) {
    return c.json({ ok: false, code: 'turnstile_failed' }, 400)
  }

  // The per-IP rule doesn't apply to the staging load test (all its synthetic users come from one machine).
  const rules = [
    [`login-email:addr:${email}`, PER_EMAIL],
    [`login-email:addr-ip:${email}:${ip ?? 'none'}`, PER_EMAIL_IP],
    ...(testBypass ? [] : [[`login-email:ip:${ip ?? 'none'}`, PER_IP] as const]),
  ] as const
  for (const [key, rule] of rules) {
    const r = await consume(c.env.DB, c.env.BETTER_AUTH_SECRET, key, rule)
    if (!r.allowed) {
      c.header('Retry-After', String(r.retryAfter))
      return c.json({ ok: false, code: 'rate_limited', retry_after_s: r.retryAfter }, 429)
    }
  }

  const capture: LoginCapture = {}
  const auth = createAuth(c.env, capture)
  const headers = c.req.raw.headers
  await auth.api.signInMagicLink({ body: { email, callbackURL: '/' }, headers })
  await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' }, headers })
  if (!capture.token || !capture.otp) throw new Error('login capture incomplete')

  // The link opens the SPA, which reads the token from the fragment and calls /api/auth/magic-link/verify. Link
  // scanners that prefetch URLs (Outlook Safe Links and the like) can't burn the single-use token, and the fragment
  // never reaches a server log.
  const link = `${c.env.APP_URL}/login/verify#token=${encodeURIComponent(capture.token)}`
  const job: EmailJob = { kind: 'login', to: email, link, otp: capture.otp, created_at: Date.now() }
  await c.env.Q_EMAIL.send(job)
  setCookie(c, OTP_NONCE_COOKIE, await issueOtpNonce(c.env, email), {
    httpOnly: true,
    secure: c.env.APP_URL.startsWith('https://'),
    sameSite: 'Strict',
    path: OTP_NONCE_PATH,
    maxAge: LOGIN_EXPIRY_MINUTES * 60,
  })
  return c.json({ ok: true })
})

/**
 * Security audit F-07: the emailed link's page names the account the link signs in to (masked) before the user
 * presses Continue, so a link someone else sent can't quietly sign you in to their account. Doesn't use the token.
 * POST, so the token stays out of URLs and logs. 404 for an unknown, used or expired link.
 */
const LINK_INFO_PER_IP = { window: 600, max: 30 }
authRoutes.post('/login/link-info', async (c) => {
  const body = await c.req.json<{ token?: unknown }>().catch(() => ({}) as { token?: unknown })
  const token = typeof body.token === 'string' ? body.token : ''
  if (!token || token.length > 256) return c.json({ ok: false, code: 'not_found' }, 404)
  if (!sinkKeyValid(c.env, c.req.header('x-email-sink-key'))) {
    const r = await consume(c.env.DB, c.env.BETTER_AUTH_SECRET, `link-info:ip:${c.req.header('cf-connecting-ip') ?? 'none'}`, LINK_INFO_PER_IP)
    if (!r.allowed) {
      c.header('Retry-After', String(r.retryAfter))
      return c.json({ ok: false, code: 'too_many_requests', retry_after_s: r.retryAfter }, 429)
    }
  }
  // Better Auth's magic-link plugin with storeToken: 'hashed' keys the row by base64url(SHA-256(token)), unpadded.
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
  const hashed = btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const row = await c.env.DB.prepare('SELECT value, "expiresAt" AS expires FROM verification WHERE identifier = ?1')
    .bind(`magic-link:${hashed}`)
    .first<{ value: string; expires: string }>()
  let email = ''
  try {
    email = String((JSON.parse(row?.value ?? '{}') as { email?: unknown }).email ?? '')
  } catch {
    email = ''
  }
  if (!row || !email.includes('@') || new Date(row.expires).getTime() < Date.now()) return c.json({ ok: false, code: 'not_found' }, 404)
  return c.json({ ok: true, email: maskEmail(email) })
})

/** a•••@example.com: enough for the owner to recognise, not the full address. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  return `${email.slice(0, Math.min(1, at))}•••${email.slice(at)}`
}

// Staging/local only: an automated test reads the email "sent" to a sink address. 404 unless the sink key matches.
authRoutes.get('/test/email-sink', async (c) => {
  const to = c.req.query('to') ?? ''
  if (!sinkEnabled(c.env) || !isSinkAddress(to) || !sinkKeyValid(c.env, c.req.header('x-email-sink-key'))) {
    return c.json({ ok: false, code: 'not_found' }, 404)
  }
  const mail = await takeSink(c.env, to)
  return mail ? c.json({ ok: true, ...mail }) : c.json({ ok: false, code: 'empty' }, 404)
})
