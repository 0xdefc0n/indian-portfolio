// GET /api/usage (plan §11, M16): the fair-use limits and how much of each the account has used, for Settings.
import { Hono } from 'hono'
import { exportQuota, failQuota, LIMITS, uploadQuota } from '../lib/limits'
import { quotaWindow } from '../lib/quota'
import { requireSession } from '../middleware/session'
import type { AppBindings } from '../types'

export const usageRoutes = new Hono<AppBindings>()

usageRoutes.get('/usage', requireSession(), async (c) => {
  const db = c.env.DB
  const uid = c.var.user.id
  const hid = c.var.householdId
  const now = Date.now()
  const counters = [...uploadQuota(uid), failQuota(uid), exportQuota(uid)]
  // One round trip: the four quota counters, then the household's members, open jobs and manual assets.
  const rows = await db.batch<{ n: number }>([
    ...counters.map((s) =>
      db.prepare('SELECT count AS n FROM quota WHERE subject = ?1 AND metric = ?2 AND window = ?3').bind(s.subject, s.metric, quotaWindow(s.period, now)),
    ),
    db.prepare('SELECT COUNT(*) AS n FROM member WHERE household_id = ?1').bind(hid),
    db.prepare(`SELECT COUNT(*) AS n FROM parse_job WHERE household_id = ?1 AND status IN ('queued','parsing')`).bind(hid),
    db.prepare('SELECT COUNT(*) AS n FROM manual_asset WHERE household_id = ?1').bind(hid),
  ])
  const n = (i: number) => rows[i]?.results[0]?.n ?? 0
  const item = (used: number, limit: number) => ({ used, limit })
  c.header('Cache-Control', 'no-store')
  return c.json({
    uploads_today: item(n(0), LIMITS.uploadsPerDay),
    uploads_month: item(n(1), LIMITS.uploadsPerMonth),
    failed_uploads_hour: item(n(2), LIMITS.failedParsesPerHour),
    exports_today: item(n(3), LIMITS.exportsPerDay),
    members: item(n(4), LIMITS.membersPerHousehold),
    open_uploads: item(n(5), LIMITS.openJobsPerHousehold),
    manual_assets: item(n(6), LIMITS.assetsPerHousehold),
    statements_per_member: LIMITS.statementsPerMember,
    upload_mb: LIMITS.uploadBytes / (1024 * 1024),
  })
})
