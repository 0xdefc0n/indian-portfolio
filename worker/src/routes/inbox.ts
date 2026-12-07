// /api/inbox (plan §20.1): the household's own forwarding address for statement emails (lib/statement-inbox.ts).
//   GET  /api/inbox      → { address, last }  made on first use; `last` is the last email's status (or null), which
//                          the app polls while the forward panel is open: reading → done with outcomes
//   POST /api/inbox/new  → { address, last: null }  a new address; the old one stops working at once
// 404 where the inbox isn't set up (STATEMENTS_INBOX empty).
import { Hono } from 'hono'
import { ApiError, notFound } from '../lib/errors'
import { takeQuota } from '../lib/quota'
import { householdToken, inboxAddress, inboxStatus } from '../lib/statement-inbox'
import { tenant } from '../lib/tenant'
import { requireSession } from '../middleware/session'
import type { AppBindings } from '../types'

export const inboxRoutes = new Hono<AppBindings>()
export const NEW_ADDRESSES_PER_DAY = 5
const signedIn = requireSession()

for (const [method, path, fresh] of [['get', '/inbox', false], ['post', '/inbox/new', true]] as const) {
  inboxRoutes[method](path, signedIn, async (c) => {
    if (!inboxAddress(c.env, 'x')) throw notFound()
    const t = tenant(c)
    // A new address is a fresh tag, so it has its own small daily cap (security review, 2026-12-07).
    if (fresh) {
      const q = await takeQuota(c.env, [{ subject: `household:${t.householdId}`, metric: 'inbox_new', period: 'day', limit: NEW_ADDRESSES_PER_DAY }])
      if (!q.ok) throw new ApiError(429, 'inbox_limit', { retry_after: q.retryAfter })
    }
    c.header('Cache-Control', 'private, no-store')
    const token = await householdToken(c.env, await t.vault(), t.householdId, fresh)
    return c.json({ address: inboxAddress(c.env, token), last: fresh ? null : await inboxStatus(c.env, t.householdId) })
  })
}
