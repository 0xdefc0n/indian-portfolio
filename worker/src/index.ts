// PocketFolio Worker (plan §4). Static assets (web/dist, SPA fallback) are served by the platform;
// only /api/*, "/" and /landing reach this code (assets.run_worker_first in wrangler.jsonc).
import { Hono } from 'hono'
import { handleDlqBatch, noteD1Error } from './lib/alerts'
import { handleInboundEmail } from './lib/inbound-email'
import { handleStatementEmail, isStatementsInbox } from './lib/statement-inbox'
import { CLEANUP_CRON, cleanup } from './lib/cleanup'
import { consentFromDb, NOTICE_VERSION } from './lib/consent'
import { LINKED_NOTICE_SQL, NEW_DEVICE_MS, parseLinkedNotice } from './lib/devices'
import { handleEmailBatch, type EmailJob } from './lib/email'
import { LANDING_PATH, landingRedirect, serveHome, serveShell, SHELL_PATH } from './lib/home'
import { RELAY_PREFIX, relayToPostHog } from './lib/posthog-relay'
import { safeEqual } from './lib/crypto'
import { KFIN_FORM_URL } from './lib/kfintech'
import { withEngine } from './lib/engine-client'
import { ApiError } from './lib/errors'
import { handleParseBatch, type ParseMessage, TMP_SWEEP_CRON, tmpSweep } from './lib/jobs'
import { handleRebuildBatch, PREBUILD_CRON, prebuild, type RebuildMessage } from './lib/snapshot'
import { handleMarketBatch, type MarketMessage, NAV_INGEST_CRONS, NAV_REPAIR_CRON, navIngest, navRepair, requestAllPrices } from './market/jobs'
import { PRICE_CRONS } from './market/prices'
import { refreshHolidays } from './market/holidays'
import { AMC_CRON, requestAmc } from './market/amc-scrape'
import { requestStocks, STOCKS_CRON } from './market/stocks'
import { ipRateLimit } from './middleware/rate-limit'
import { fromAppFetch, requireSession } from './middleware/session'
import { withApiHeaders, withPageNonce } from './lib/security-headers'
import { accountRoutes } from './routes/account'
import { assetRoutes } from './routes/assets'
import { authRoutes } from './routes/auth'
import { deviceRoutes } from './routes/devices'
import { fireRoutes } from './routes/fire'
import { hookRoutes } from './routes/hooks'
import { loadTestRoutes } from './routes/loadtest'
import { jobRoutes } from './routes/jobs'
import { inboxRoutes } from './routes/inbox'
import { kfintechRoutes, relayOn } from './routes/kfintech'
import { marketRoutes } from './routes/market'
import { memberRoutes } from './routes/members'
import { metricRoutes } from './routes/metrics'
import { portfolioRoutes } from './routes/portfolio'
import { sipRoutes } from './routes/sips'
import { statementRoutes } from './routes/statements'
import { tradebookRoutes } from './routes/tradebooks'
import { usageRoutes } from './routes/usage'
import type { AppBindings, AppEnv } from './types'

export { EngineBatch, EngineFast } from './engine'
export { EnginePool } from './engine-pool'
export { MarketGateway } from './market-gateway'

type EngineHealth = { ok: boolean; version: string; isin_db: string | null; busy: boolean }

const app = new Hono<AppBindings>().basePath('/api')

// Before every route: the per-IP limit (§11). The per-user one is in requireSession.
app.use('*', ipRateLimit)

// Public health: shallow. It answers from the Worker alone, so an anonymous caller can't lease an EngineFast slot or
// start a container (security audit F-04).
app.get('/health', (c) => c.json({ ok: true }))

// Deep health, for the CI smoke tests and the operator: Worker → EnginePool → EngineFast-<n> (fill-first, so normally
// -0) → engine GET /health. Needs the HEALTH_CHECK_KEY secret in x-health-key; a 404 without it or when it's unset.
app.get('/health/deep', async (c) => {
  const key = c.env.HEALTH_CHECK_KEY ?? ''
  if (key.length < 32 || !safeEqual(c.req.header('x-health-key') ?? '', key)) return c.json({ ok: false, code: 'not_found' }, 404)
  const result = await withEngine(c.env, { cls: 'fast', record: false }, async (engine) => {
    const res = await engine.fetch('http://engine/health')
    if (!res.ok) throw new EngineUnavailable(`engine /health ${res.status}`)
    return res.json<EngineHealth>()
  })
  if (!result.ok) {
    c.header('Retry-After', String(result.eta_s))
    return c.json({ ok: false, code: 'busy', eta_s: result.eta_s }, 503)
  }
  return c.json({
    ok: true,
    engine: { version: result.value.version, isin_db: result.value.isin_db, slot: result.slot },
  })
})

// ─── Public ──────────────────────────────────────────────────────────────────────────────────────────────────────
app.route('/', authRoutes)
app.route('/', deviceRoutes) // QR login and /link; the signed-in routes there take requireSession themselves
app.route('/', marketRoutes)
app.route('/', loadTestRoutes) // staging only: 404 without the email-sink key (M16)
app.route('/', hookRoutes) // Cloudflare Notifications → Telegram (M16): 404 without the webhook secret

app.get('/config', (c) =>
  c.json({
    // D8: CDSL OTP fetch is "Coming soon". D9 (revised): the KFintech request relay, per environment (KFINTECH_RELAY).
    features: { cdsl_fetch: false, kfintech_auto: relayOn(c.env), stocks: true },
    kfintech_form_url: KFIN_FORM_URL,
    // The statements inbox's base address (§20.1); each household forwards to its own statements+<token>@ address
    // (GET /api/inbox). null where it isn't set up.
    statements_inbox: c.env.STATEMENTS_INBOX || null,
    turnstile_site_key: c.env.TURNSTILE_SITE_KEY,
  }),
)

// ─── Signed in ───────────────────────────────────────────────────────────────────────────────────────────────────
// Every route below takes requireSession() (per route, so unknown paths stay JSON 404s). Routes read c.var.user and
// c.var.householdId and never take a household from the client (§9.1). requireSession() also gates on consent to
// the current notice (403 consent_required, M14); /me, /consent, export and delete account opt out.

app.get('/me', requireSession({ consent: false }), async (c) => {
  const user = c.var.user
  const now = Date.now()
  // One query: the household, plus devices linked by QR since this session last looked (plan §7.4: the one-time
  // "New device linked" notice on the account's other devices).
  const [row, consentOk] = await Promise.all([
    c.env.DB.prepare(`SELECT id, created_at, ${LINKED_NOTICE_SQL} AS linked FROM household WHERE id = ?1`)
      .bind(c.var.householdId, user.id, c.var.sessionId, Math.max(c.var.sessionCreatedAt, now - NEW_DEVICE_MS))
      .first<{ id: string; created_at: number; linked: string | null }>(),
    c.var.consentOk || consentFromDb(c.env.DB, user.id, c.var.sessionId),
  ])
  // A deleted account's other devices can hold a valid cookie cache for up to 5 min; the SPA loads /me first.
  if (!row) return c.json({ ok: false, code: 'unauthorized' }, 401)
  const linked = parseLinkedNotice(row.linked)
  // Shown once per session: the next /me starts after now. Rare (only after a link), so the write costs nothing.
  // Only the app's own fetch marks it seen, so a link from another site can't hide it (security audit F-14).
  if (linked.length && fromAppFetch(c)) await c.env.DB.prepare('UPDATE session SET "noticeAt" = ?1 WHERE id = ?2').bind(now, c.var.sessionId).run()
  return c.json({
    user: { name: user.name, email: user.email, image: user.image ?? null },
    household: { id: row.id, created_at: row.created_at },
    consent_ok: consentOk,
    notice_version: NOTICE_VERSION,
    new_devices: linked,
  })
})

app.route('/', accountRoutes)
app.route('/', memberRoutes)
app.route('/', statementRoutes)
app.route('/', kfintechRoutes)
app.route('/', inboxRoutes)
app.route('/', jobRoutes)
app.route('/', portfolioRoutes)
app.route('/', sipRoutes)
app.route('/', assetRoutes)
app.route('/', tradebookRoutes)
app.route('/', fireRoutes)
app.route('/', metricRoutes)
app.route('/', usageRoutes)

app.notFound((c) => c.json({ ok: false, code: 'not_found' }, 404))

// Privacy (§0.1): log the error class only, never messages that could carry request data.
app.onError(async (err, c) => {
  if (err instanceof ApiError) {
    if (typeof err.extra.retry_after === 'number') c.header('Retry-After', String(err.extra.retry_after))
    return c.json({ ok: false, code: err.code, ...err.extra }, err.status)
  }
  await noteD1Error(c.env, err, 'api')
  console.error('api_error', err.name)
  if (err instanceof EngineUnavailable || err.name === 'EngineStartError') {
    return c.json({ ok: false, code: 'engine_unavailable' }, 502)
  }
  return c.json({ ok: false, code: 'internal' }, 500)
})


class EngineUnavailable extends Error {
  override name = 'EngineUnavailable'
}

export default {
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url)
    // Pages get their security headers from web/dist/_headers, also through env.ASSETS (M16), plus a fresh CSP nonce
    // for Cloudflare's injected Bot Fight Mode script. Files (assets, images, fonts) never reach the Worker.
    if (pathname === '/') return withPageNonce(await serveHome(req, env)) // signed in → the app, else the landing page
    if (pathname === LANDING_PATH) return landingRedirect(req)
    if (pathname === SHELL_PATH) return withPageNonce(await serveShell(req, env)) // the service worker's app shell
    if (pathname.startsWith(RELAY_PREFIX)) return relayToPostHog(req, env) // product analytics (lib/posthog-relay.ts)
    if (!pathname.startsWith('/api/') && pathname !== '/api') return withPageNonce(await env.ASSETS.fetch(req))
    return withApiHeaders(await app.fetch(req, env, ctx))
  },

  // Dispatch on event.cron (wrangler.jsonc triggers).
  async scheduled(controller, env, ctx) {
    const cron = controller.cron
    if (cron === CLEANUP_CRON) {
      ctx.waitUntil(cleanup(env, { now: controller.scheduledTime }).then(() => undefined))
      return
    }
    if (cron === TMP_SWEEP_CRON) {
      ctx.waitUntil(tmpSweep(env).then(() => undefined))
      return
    }
    if (NAV_INGEST_CRONS.includes(cron)) {
      ctx.waitUntil(navIngest(env, { cron, now: controller.scheduledTime }).then(() => undefined))
      // Exchange prices for shares and bonds (M20): today's close at 23:00 IST, the official one at 07:00 IST.
      if (PRICE_CRONS.includes(cron)) ctx.waitUntil(requestAllPrices(env, controller.scheduledTime, cron))
      return
    }
    if (cron === PREBUILD_CRON) {
      // The fallback: the 10:00 IST nav-ingest run normally made the day final and prebuilt already (once per date).
      ctx.waitUntil(prebuild(env, { now: controller.scheduledTime }).then(() => undefined))
      return
    }
    if (cron === NAV_REPAIR_CRON) {
      ctx.waitUntil(navRepair(env, { now: controller.scheduledTime }).then(() => undefined))
      return
    }
    if (cron === AMC_CRON) {
      // The AMC disclosure scrapers (M18): each AMC once a month, retried daily until its month is out.
      ctx.waitUntil(requestAmc(env, controller.scheduledTime, true).then(() => undefined))
      return
    }
    if (cron === STOCKS_CRON) {
      // The daily BharatStock run (M11): continues what yesterday's budget left, and fetches newer months.
      ctx.waitUntil(requestStocks(env, controller.scheduledTime, true).then(() => undefined))
      // Exchange holidays for SIP run days (M12): fetched at most weekly, before the 10:00 IST builds.
      ctx.waitUntil(refreshHolidays(env, { now: controller.scheduledTime }).then(() => undefined))
      return
    }
    console.log('cron_unhandled', controller.cron)
  },

  // Incoming email. The statements inbox (§20.1): forwarded CAS emails become uploads, never copied anywhere. Every
  // other address (M16, Email Routing's catch-all for @pocketfolio.in) → an inbox copy and the owner's Telegram.
  async email(message, env) {
    if (isStatementsInbox(env, message.to)) {
      await handleStatementEmail(message, env)
      return
    }
    await handleInboundEmail(message, env)
  },

  // Queue names carry an environment suffix (pf-email-staging). A queue with no consumer here retries (then the DLQ).
  async queue(batch, env) {
    if (batch.queue.startsWith('pf-dlq')) return handleDlqBatch(batch, env) // alerts (M16)
    if (batch.queue.startsWith('pf-email')) return handleEmailBatch(batch as MessageBatch<EmailJob>, env)
    if (batch.queue.startsWith('pf-parse')) return handleParseBatch(batch as MessageBatch<ParseMessage>, env)
    if (batch.queue.startsWith('pf-market')) return handleMarketBatch(batch as MessageBatch<MarketMessage>, env)
    if (batch.queue.startsWith('pf-rebuild')) return handleRebuildBatch(batch as MessageBatch<RebuildMessage>, env)
    console.log('queue_unhandled', batch.queue, batch.messages.length)
    batch.retryAll({ delaySeconds: 60 })
  },
} satisfies ExportedHandler<AppEnv>
