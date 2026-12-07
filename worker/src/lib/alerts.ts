// Operational alerts (plan §17 Phase 6, M16). Each problem writes one structured log line with an `alert` field
// (Workers Logs indexes it) and posts to the owner's Telegram group, at most once per kind every 15 minutes
// (owner, 2026-12-02: Telegram instead of email, so an alert still arrives when email is what's broken).
// See docs/OPERATIONS.md.
// Privacy (§0.1): only the kind, counts, codes and error class names. Never IDs that could tie to a person, never
// message text.
import { sendTelegram, telegramEnabled } from './telegram'

export type AlertKind =
  | 'dlq' // a queue message gave up after its retries
  | 'engine_5xx' // the engine answered 5xx (other than a retried 503 busy)
  | 'engine_start' // a container didn't start
  | 'd1_overloaded' // D1 refused a query: too many queued
  | 'stuck_jobs' // a parse job has been queued for over an hour
  | 'email_daily_limit' // Email Service's daily quota is used up (§7.3)
  | 'email_config' // a sender or account problem that retrying can't fix (§7.3)
  | 'nav_fetch' // a scheduled NAV fetch got nothing twice (§10.4)
  | 'kfintech' // KFintech's form kept failing: requests paused, users get the manual steps (§20.1)

export type AlertFields = Record<string, string | number | boolean | null>

type AlertEnv = Pick<Env, 'ENGINE_POOL' | 'TELEGRAM_BOT_TOKEN' | 'TELEGRAM_CHAT_ID'> & { APP_URL: string }

/** What each alert means, for the Telegram message. */
const MEANING: Record<AlertKind, string> = {
  dlq: 'Queue messages gave up after their retries (dead-letter queue).',
  engine_5xx: 'The engine answered with a server error or could not be reached.',
  engine_start: 'An engine container did not start.',
  d1_overloaded: 'D1 refused queries: too many queued (overloaded).',
  stuck_jobs: 'A statement upload has been queued for over an hour: the parse queue may be stuck.',
  email_daily_limit: "Email Service's daily quota is used up: sign-in emails are waiting.",
  email_config: 'Email Service refused to send (sender or account problem). Those emails were dropped.',
  nav_fetch: 'A scheduled NAV fetch got nothing twice in a row.',
  kfintech: "KFintech's statement form kept failing (blocked, down or changed). Requests are paused for 10 minutes; users see the manual steps.",
}

/** At most one Telegram message per kind in this long. Every occurrence is still in the logs. */
export const ALERT_EVERY_MS = 15 * 60_000
const lastSent = new Map<AlertKind, number>() // this isolate's guard, so a burst never reaches D1 more than once

/**
 * One message per kind per window across every isolate and location: the gate is the EnginePool Durable Object, not
 * D1, since D1 overloaded is itself an alert (a D1-based mute failed open and flooded the group in the load test).
 * If the gate can't be reached, nothing is sent: the logs still have every occurrence.
 */
async function shouldNotify(env: AlertEnv, kind: AlertKind, now: number): Promise<boolean> {
  if (now - (lastSent.get(kind) ?? 0) < ALERT_EVERY_MS) return false
  lastSent.set(kind, now)
  try {
    return await env.ENGINE_POOL.getByName('pool').alertGate(kind, now, ALERT_EVERY_MS)
  } catch (err) {
    console.error('alert_gate_failed', (err as Error).name)
    return false
  }
}

/** Undo shouldNotify's claim on the window, if it is still this call's claim. */
async function releaseGate(env: AlertEnv, kind: AlertKind, now: number): Promise<void> {
  if (lastSent.get(kind) === now) lastSent.delete(kind)
  try {
    await env.ENGINE_POOL.getByName('pool').alertGateRelease(kind, now)
  } catch (err) {
    console.error('alert_gate_failed', (err as Error).name)
  }
}

/** Log the alert, and tell the owner on Telegram (throttled). Never throws. */
export async function raiseAlert(env: AlertEnv, kind: AlertKind, fields: AlertFields = {}, now = Date.now()): Promise<void> {
  console.error({ alert: kind, ...fields })
  if (!telegramEnabled(env)) return
  try {
    if (!(await shouldNotify(env, kind, now))) return
    const where = new URL(env.APP_URL).host
    const detail = Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')
    const text = `⚠️ PocketFolio alert: ${kind} (${where})\n${MEANING[kind]}${detail ? `\n\n${detail}` : ''}\n\nRepeats are muted for 15 min; every one is in Workers Logs.`
    // A send that failed (Telegram down or rate-limited, e.g. by an inbound-email flood) gives the window back, so
    // the next occurrence tries again instead of staying muted for 15 min (security audit NV-03).
    if (!(await sendTelegram(env, text, { maxParts: 1 }))) await releaseGate(env, kind, now)
  } catch (err) {
    console.error('alert_notify_failed', (err as Error).name)
  }
}

/** Forget the throttle (tests). */
export const resetAlertThrottle = () => lastSent.clear()

/** D1's "overloaded" error (too many queued queries for one database, §3.4). */
export function isD1Overloaded(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  return /\boverloaded\b/i.test(msg) && /D1|database|queued/i.test(msg)
}

/** Raise d1_overloaded when `err` is one, with where it happened. */
export async function noteD1Error(env: AlertEnv, err: unknown, where: string): Promise<void> {
  if (isD1Overloaded(err)) await raiseAlert(env, 'd1_overloaded', { where })
}

/** A queued parse job older than this means the queue is stuck (plan §17 Phase 6). */
export const STUCK_JOB_MS = 60 * 60_000

/** Which queue a dead-lettered message came from, told by its body's shape (the DLQ is shared). */
export function dlqSource(body: unknown): 'parse' | 'rebuild' | 'email' | 'market' | 'unknown' {
  if (!body || typeof body !== 'object') return 'unknown'
  const b = body as Record<string, unknown>
  if (typeof b.job_id === 'string') return 'parse'
  if (typeof b.household_id === 'string') return 'rebuild'
  if (typeof b.kind === 'string' && typeof b.to === 'string') return 'email'
  if (typeof b.type === 'string') return 'market'
  return 'unknown'
}

/**
 * The dead-letter queue's consumer: one alert per source queue with the count, then ack. Nothing is lost by acking:
 * a parse job is re-sent by tmp-sweep and expires after 24 h, a household is rebuilt on its next read or prebuild,
 * a market job runs again on its next cron, and a sign-in email is asked for again by the user.
 */
export async function handleDlqBatch(batch: MessageBatch<unknown>, env: AlertEnv): Promise<void> {
  const counts = new Map<string, number>()
  for (const msg of batch.messages) {
    const src = dlqSource(msg.body)
    counts.set(src, (counts.get(src) ?? 0) + 1)
    msg.ack()
  }
  for (const [source, count] of counts) await raiseAlert(env, 'dlq', { source, count })
}
