// Limits around the KFintech request relay (plan §20.1), on top of the per-household quotas in lib/limits.ts:
//
// - Cooldown: KFintech takes 5–10 minutes to email a statement, so after a sent request the household, and the email
//   address it went to, wait COOLDOWN_S before asking again ("check your inbox"). The address cooldown also spans
//   households, so nobody can use us to flood someone's inbox with statements; so does EMAIL_SUBMITS_PER_DAY.
// - Global caps: every user's request leaves from Cloudflare's network, so all of them look alike to KFintech. We keep
//   our total well below anything a person couldn't do (GLOBAL_*_PER_MIN), so its firewall has no reason to block us.
// - Circuit breaker: after FAIL_MAX failures (timeouts, 5xx, refusals) in FAIL_WINDOW_S we stop calling KFintech for
//   the rest of that window; users get the manual steps instead, and the owner gets one Telegram alert.
//
// Keys go into rate_limit HMACed (lib/rate-limit.ts): no household id or email address is stored as text.
import { raiseAlert } from './alerts'
import { hmacHex } from './crypto'
import { ApiError } from './errors'
import { consume } from './rate-limit'
import type { AppEnv } from '../types'

export const COOLDOWN_S = 10 * 60
export const EMAIL_SUBMITS_PER_DAY = 5
export const GLOBAL_CAPTCHAS_PER_MIN = 60
export const GLOBAL_SUBMITS_PER_MIN = 20
export const FAIL_WINDOW_S = 10 * 60
export const FAIL_MAX = 5

type GuardEnv = Pick<AppEnv, 'DB' | 'BETTER_AUTH_SECRET'>

const rowKey = (env: GuardEnv, key: string) => hmacHex(env.BETTER_AUTH_SECRET, `rl:${key}`) // as consume() keys them
const householdKey = (id: string) => `kfin-sent:h:${id}`
const emailKey = (email: string) => `kfin-sent:e:${email.trim().toLowerCase()}`

/** Seconds left on a cooldown (0 when none). */
async function left(env: GuardEnv, key: string, now: number): Promise<number> {
  const row = await env.DB.prepare('SELECT reset_at FROM rate_limit WHERE key = ?1 AND reset_at > ?2')
    .bind(await rowKey(env, key), now)
    .first<{ reset_at: number }>()
  return row ? Math.max(1, Math.ceil((row.reset_at - now) / 1000)) : 0
}

/** 429 kfintech_wait while the household, or the email address, had a request sent in the last COOLDOWN_S. */
export async function assertNoCooldown(env: GuardEnv, householdId: string, email: string | null, now = Date.now()): Promise<void> {
  const wait = Math.max(await left(env, householdKey(householdId), now), email ? await left(env, emailKey(email), now) : 0)
  if (wait) throw new ApiError(429, 'kfintech_wait', { retry_after: wait })
}

/** After KFintech accepted a request: start both cooldowns. */
export async function startCooldown(env: GuardEnv, householdId: string, email: string, now = Date.now()): Promise<void> {
  const sql = `INSERT INTO rate_limit (key, count, reset_at) VALUES (?1, 1, ?2)
               ON CONFLICT (key) DO UPDATE SET count = 1, reset_at = excluded.reset_at`
  const until = now + COOLDOWN_S * 1000
  await env.DB.batch([
    env.DB.prepare(sql).bind(await rowKey(env, householdKey(householdId)), until),
    env.DB.prepare(sql).bind(await rowKey(env, emailKey(email)), until),
  ])
}

/** The daily cap on forms sent for one email address, across households: its quota subject (HMACed). */
export const emailSubject = async (env: GuardEnv, email: string) => `kfin-email:${(await hmacHex(env.BETTER_AUTH_SECRET, `kfin-email:${email.trim().toLowerCase()}`)).slice(0, 32)}`

/** 503 kfintech_busy when every user together is over the per-minute cap for this kind of call. */
export async function assertGlobalSlot(env: GuardEnv, kind: 'captcha' | 'submit', now = Date.now()): Promise<void> {
  const max = kind === 'captcha' ? GLOBAL_CAPTCHAS_PER_MIN : GLOBAL_SUBMITS_PER_MIN
  const r = await consume(env.DB, env.BETTER_AUTH_SECRET, `kfin-global:${kind}`, { window: 60, max }, now)
  if (!r.allowed) throw new ApiError(503, 'kfintech_busy', { retry_after: r.retryAfter ?? 60 })
}

const FAIL_KEY = 'kfin-failures'

/** 503 kfintech_unavailable, without calling KFintech, while the breaker is open. */
export async function assertBreakerClosed(env: GuardEnv, now = Date.now()): Promise<void> {
  const row = await env.DB.prepare('SELECT count, reset_at FROM rate_limit WHERE key = ?1 AND reset_at > ?2')
    .bind(await rowKey(env, FAIL_KEY), now)
    .first<{ count: number; reset_at: number }>()
  if (row && row.count >= FAIL_MAX) throw new ApiError(503, 'kfintech_unavailable', { retry_after: Math.max(1, Math.ceil((row.reset_at - now) / 1000)) })
}

/**
 * Count a KFintech failure; the one that opens the breaker raises an alert. Never throws. With `householdId` (a
 * refusal, which a user's own input might cause), each household counts at most once per window, so one account
 * can't pause the relay for everyone (security review, 2026-12-07); timeouts and 5xx always count.
 */
export async function noteFailure(env: GuardEnv & Parameters<typeof raiseAlert>[0], reason: string, now = Date.now(), householdId?: string): Promise<void> {
  try {
    if (householdId && !(await consume(env.DB, env.BETTER_AUTH_SECRET, `kfin-refused:h:${householdId}`, { window: FAIL_WINDOW_S, max: 1 }, now)).allowed) return
    const r = await consume(env.DB, env.BETTER_AUTH_SECRET, FAIL_KEY, { window: FAIL_WINDOW_S, max: FAIL_MAX - 1 }, now)
    if (!r.allowed) await raiseAlert(env, 'kfintech', { reason, window_min: FAIL_WINDOW_S / 60 }, now)
  } catch (err) {
    console.error('kfintech_guard_failed', (err as Error).name)
  }
}
