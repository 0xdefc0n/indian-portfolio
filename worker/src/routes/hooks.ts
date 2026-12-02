// POST /api/hooks/cloudflare (M16): Cloudflare Notifications (billing usage and budget alerts) call this webhook,
// and the Worker passes them on to the owner's Telegram group. Cloudflare sends the shared secret in cf-webhook-auth;
// anything without it is a 404. Notifications carry account figures, never user data.
import { Hono } from 'hono'
import { safeEqual } from '../lib/crypto'
import { sendTelegram } from '../lib/telegram'
import type { AppBindings } from '../types'

export const hookRoutes = new Hono<AppBindings>()

type CloudflareNotification = { name?: unknown; text?: unknown; alert_type?: unknown; ts?: unknown }

hookRoutes.post('/hooks/cloudflare', async (c) => {
  const secret = c.env.NOTIFY_WEBHOOK_SECRET ?? ''
  const given = c.req.header('cf-webhook-auth') ?? ''
  if (secret.length < 32 || !safeEqual(given, secret)) return c.json({ ok: false, code: 'not_found' }, 404)
  const n = await c.req.json<CloudflareNotification>().catch(() => ({}) as CloudflareNotification)
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const title = str(n.name) || str(n.alert_type) || 'Notification'
  const text = `🔔 Cloudflare: ${title}\n${str(n.text).slice(0, 3500)}`
  const sent = await sendTelegram(c.env, text, { maxParts: 1 })
  console.log('cloudflare_notification', { type: str(n.alert_type) || 'unknown', sent })
  return c.json({ ok: true })
})
