// /api/inbox (plan §20.1): the household's own forwarding address for statement emails (lib/statement-inbox.ts).
//   GET  /api/inbox      → { address }  made on first use
//   POST /api/inbox/new  → { address }  a new address; the old one stops working at once
// 404 where the inbox isn't set up (STATEMENTS_INBOX empty).
import { Hono } from 'hono'
import { notFound } from '../lib/errors'
import { householdToken, inboxAddress } from '../lib/statement-inbox'
import { tenant } from '../lib/tenant'
import { requireSession } from '../middleware/session'
import type { AppBindings } from '../types'

export const inboxRoutes = new Hono<AppBindings>()
const signedIn = requireSession()

for (const [method, path, fresh] of [['get', '/inbox', false], ['post', '/inbox/new', true]] as const) {
  inboxRoutes[method](path, signedIn, async (c) => {
    if (!inboxAddress(c.env, 'x')) throw notFound()
    const t = tenant(c)
    const token = await householdToken(c.env, await t.vault(), t.householdId, fresh)
    return c.json({ address: inboxAddress(c.env, token) })
  })
}
