// Operational alerts (plan §17 Phase 6, M16). Each problem writes one structured log line with an `alert` field.
// Workers Logs indexes the fields, and a Workers Observability alert on `alert` (set up in Cloudflare, see
// docs/OPERATIONS.md) emails the owner. The app itself sends nothing, so an alert still arrives when email is the
// thing that's broken.
// Privacy (§0.1): only the kind, counts, codes and error class names. Never IDs that could tie to a person, never
// message text.

export type AlertKind =
  | 'dlq' // a queue message gave up after its retries
  | 'engine_5xx' // the engine answered 5xx (other than a retried 503 busy)
  | 'engine_start' // a container didn't start
  | 'd1_overloaded' // D1 refused a query: too many queued
  | 'stuck_jobs' // a parse job has been queued for over an hour
  | 'email_daily_limit' // Email Service's daily quota is used up (§7.3)
  | 'email_config' // a sender or account problem that retrying can't fix (§7.3)
  | 'nav_fetch' // a scheduled NAV fetch got nothing twice (§10.4)

export type AlertFields = Record<string, string | number | boolean | null>

export function raiseAlert(kind: AlertKind, fields: AlertFields = {}): void {
  console.error({ alert: kind, ...fields })
}

/** D1's "overloaded" error (too many queued queries for one database, §3.4). */
export function isD1Overloaded(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  return /\boverloaded\b/i.test(msg) && /D1|database|queued/i.test(msg)
}

/** Raise d1_overloaded when `err` is one, with where it happened. Returns the error so callers can rethrow it. */
export function noteD1Error(err: unknown, where: string): unknown {
  if (isD1Overloaded(err)) raiseAlert('d1_overloaded', { where })
  return err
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
export function handleDlqBatch(batch: MessageBatch<unknown>): void {
  const counts = new Map<string, number>()
  for (const msg of batch.messages) {
    const src = dlqSource(msg.body)
    counts.set(src, (counts.get(src) ?? 0) + 1)
    msg.ack()
  }
  for (const [source, count] of counts) raiseAlert('dlq', { source, count })
}
