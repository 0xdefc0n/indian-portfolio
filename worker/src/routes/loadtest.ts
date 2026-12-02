// Staging-only helpers for the load tests (M16, plan §16 "Load"; worker/scripts/load-test.ts). Every route answers
// 404 unless the request carries the email-sink key, which production never has (the same gate as
// /api/test/email-sink). They only ever touch synthetic accounts (@sink.pocketfolio.test addresses).
// Privacy (§0.1): answers are counts and timings only.
import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { deleteAccount } from '../lib/account'
import { SINK_DOMAIN, sinkKeyValid } from '../lib/email'
import { enginePool } from '../lib/engine-client'
import { prebuild } from '../lib/snapshot'
import { marketStatus } from './market'
import type { AppBindings } from '../types'

export const loadTestRoutes = new Hono<AppBindings>()

const sinkOnly = createMiddleware<AppBindings>(async (c, next) => {
  if (!sinkKeyValid(c.env, c.req.header('x-email-sink-key'))) return c.json({ ok: false, code: 'not_found' }, 404)
  await next()
})

// Households whose owner is a synthetic sink user.
const SINK_HOUSEHOLDS = `SELECT h.id FROM household h JOIN user u ON u.id = h.owner_user_id WHERE u.email LIKE '%@${SINK_DOMAIN}'`

/** Where the synthetic households stand: jobs by status, snapshots built since `since` (ms), and the pool. */
loadTestRoutes.get('/test/load/stats', sinkOnly, async (c) => {
  const since = Number(c.req.query('since') ?? 0) || 0
  const db = c.env.DB
  const [jobs, snaps, users] = await db.batch<Record<string, number>>([
    db.prepare(
      `SELECT status, COUNT(*) AS n, SUM(blob_key IS NOT NULL) AS parked FROM parse_job WHERE household_id IN (${SINK_HOUSEHOLDS}) GROUP BY status`,
    ),
    db
      .prepare(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(built_at >= ?1), 0) AS built_since,
                COALESCE(SUM(status = 'building'), 0) AS building,
                COALESCE(SUM(status = 'failed'), 0) AS failed,
                COALESCE(SUM(requested_at IS NOT NULL AND requested_at > COALESCE(built_at, 0)), 0) AS pending,
                MIN(CASE WHEN built_at >= ?1 THEN built_at END) AS first_built,
                MAX(CASE WHEN built_at >= ?1 THEN built_at END) AS last_built
         FROM snapshot WHERE household_id IN (${SINK_HOUSEHOLDS})`,
      )
      .bind(since),
    db.prepare(`SELECT COUNT(*) AS n FROM user WHERE email LIKE '%@${SINK_DOMAIN}'`),
  ])
  const byStatus: Record<string, number> = {}
  let parked = 0
  for (const r of jobs?.results ?? []) {
    byStatus[String(r.status)] = Number(r.n)
    parked += Number(r.parked ?? 0)
  }
  return c.json({
    users: users?.results[0]?.n ?? 0,
    jobs: byStatus,
    parked,
    snapshots: snaps?.results[0] ?? {},
    pool: await enginePool(c.env).status(),
    at: Date.now(),
  })
})

/**
 * Run the nightly prebuild now, as if the latest NAV day had just become final. `spread_s` overrides the 30-minute
 * spread of the rebuild messages (0 sends them all at once, the worst case). A rebuild whose inputs haven't changed
 * is skipped, and on a real night the new market day changes them; `stale: true` stands in for that by clearing the
 * synthetic households' inputs hash, so each of them is really rebuilt.
 */
loadTestRoutes.post('/test/load/prebuild', sinkOnly, async (c) => {
  const body = await c.req.json<{ spread_s?: unknown; stale?: unknown }>().catch(() => ({}) as Record<string, unknown>)
  if (body.stale === true) await c.env.DB.prepare(`UPDATE snapshot SET inputs_hash = NULL WHERE household_id IN (${SINK_HOUSEHOLDS})`).run()
  const spread = typeof body.spread_s === 'number' && body.spread_s >= 0 ? Math.min(body.spread_s, 3_600) : undefined
  const day = (await marketStatus(c.env)).latest_nav_date
  if (day) await c.env.DB.prepare('DELETE FROM prebuild_run WHERE market_date = ?1').bind(day).run()
  const now = Date.now()
  const result = await prebuild(c.env, { now, spreadS: spread })
  return c.json({ ...result, at: now })
})

/**
 * Delete synthetic accounts (and everything in them): up to `limit`, stopping after ~20 s so a request never runs
 * long (M16: 50 in one request outlasted the client's timeout). `prefix` takes only user ids starting with it, so
 * several callers can work in parallel without picking the same accounts. Call until `left` is 0.
 */
loadTestRoutes.post('/test/load/purge', sinkOnly, async (c) => {
  const body = await c.req.json<{ limit?: unknown; prefix?: unknown }>().catch(() => ({}) as Record<string, unknown>)
  const limit = typeof body.limit === 'number' ? Math.max(1, Math.min(50, Math.floor(body.limit))) : 20
  const prefix = typeof body.prefix === 'string' && /^[A-Za-z0-9]{0,2}$/.test(body.prefix) ? body.prefix : ''
  const rows = await c.env.DB.prepare(
    `SELECT u.id AS user_id, u.email, h.id AS household_id FROM user u JOIN household h ON h.owner_user_id = u.id
     WHERE u.email LIKE '%@${SINK_DOMAIN}' AND u.id LIKE ?2 || '%' LIMIT ?1`,
  )
    .bind(limit, prefix)
    .all<{ user_id: string; email: string; household_id: string }>()
  const until = Date.now() + 20_000
  let objects = 0
  let deleted = 0
  for (const r of rows.results) {
    if (Date.now() > until) break
    const res = await deleteAccount(c.env, { userId: r.user_id, householdId: r.household_id, email: r.email }, { event: 'account_deleted', notify: false })
    objects += res.objects
    deleted++
  }
  // Sink users that never got a household (a sign-in that stopped half-way).
  await c.env.DB.prepare(`DELETE FROM user WHERE email LIKE '%@${SINK_DOMAIN}' AND id NOT IN (SELECT owner_user_id FROM household)`).run()
  const left = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM user WHERE email LIKE '%@${SINK_DOMAIN}'`).first<{ n: number }>()
  return c.json({ deleted, objects, left: left?.n ?? 0 })
})
