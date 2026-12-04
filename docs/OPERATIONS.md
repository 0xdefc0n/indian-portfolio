# PocketFolio: operations

How the running app tells the owner something is wrong, and where incoming email goes (M16, plan §17 Phase 6).
For what to do when something is wrong, see [INCIDENT_RESPONSE.md](INCIDENT_RESPONSE.md).

Everything lands in the owner's **Telegram group** (owner, 2026-12-02: Telegram instead of email). The Worker posts
through the Bot API (`worker/src/lib/telegram.ts`), in plain text with no markup.

Secrets, all in the git-ignored `worker/.dev.vars` and set on each Worker with `wrangler secret put`:

| Secret | What |
|---|---|
| `TELEGRAM_BOT_TOKEN` | The bot's token, from @BotFather. Revoke and replace it if it's ever exposed. |
| `TELEGRAM_CHAT_ID` | The group's id: negative, e.g. `-100…`. The bot must be a member. |
| `SUPPORT_FORWARD_TO` | The inbox that gets a copy of every incoming email. It must be a verified Email Routing destination. |
| `NOTIFY_WEBHOOK_SECRET` | The shared secret Cloudflare sends in `cf-webhook-auth` to `/api/hooks/cloudflare`. |

Without the bot token or chat id nothing goes to Telegram, and every alert is still in the logs.

## Production (M17)

`pocketfolio.in` is the Worker `pocketfolio` (`wrangler.jsonc` → `env.production`). Created 2026-12-03:
- D1 `pocketfolio-app` and `pocketfolio-market` (location `apac`), R2 `pocketfolio-data` with the lifecycle rule
  `tmp-expire-1d` (`tmp/` → 1 day), queues `pf-parse`, `pf-rebuild`, `pf-market`, `pf-email`, `pf-dlq`, the Turnstile
  widget `pocketfolio-production` (domain `pocketfolio.in`) and the Google client "PocketFolio production".
- **Secrets** on `pocketfolio`, from the `PROD_*` entries in the git-ignored `worker/.dev.vars` (generated there, never
  printed): `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`/`_SECRET`, `TURNSTILE_SECRET`, `DATA_KEK_V1`, `PAN_PEPPER`,
  `ENGINE_SHARED_SECRET`, `NOTIFY_WEBHOOK_SECRET`. Shared with staging: `BHARATSTOCK_API_KEY`, the Telegram pair and
  `SUPPORT_FORWARD_TO`. **No `EMAIL_SINK_KEY`**: production has no test sink. **`DATA_KEK_V1` and `PAN_PEPPER` are
  backed up by the owner outside this machine; losing the KEK makes every household unreadable.**
- **Alerts** go to the same Telegram group as staging; each alert names its host (`pocketfolio.in` or
  `staging.pocketfolio.in`).
- **BharatStock:** one key for both Workers (60 calls a day in all, per BharatStock's docs): `BHARATSTOCK_DAILY_LIMIT` is 50 in production
  and 10 on staging.
- **Deploy:** GitHub → Actions → "Deploy production" → Run workflow on `main`. The `production` environment requires
  the owner's approval and allows only `main`. The job builds the web app with `SITE_ENV=production` (the only
  indexable build), migrates both D1s and deploys. Its health check may be challenged by Bot Fight Mode (a warning,
  not a failure); then run the deep check from your machine:
  `curl -H "x-health-key: $HEALTH_CHECK_KEY" https://pocketfolio.in/api/health/deep`. The public `/api/health` is shallow
  (no engine) since the security audit (F-04); the deep check needs the `HEALTH_CHECK_KEY` secret (Worker secret and
  GitHub environment secret, staging and production each their own value).
- **Market data seeded from staging** (owner, 2026-12-03): public data only, `INSERT OR IGNORE` so production's own
  rows stayed. Copied: `scheme`, `nav` (+ `nav_backfill`, `nav_anomaly`), `market_day`, `market_holiday`,
  `holiday_run`, `corp_action`, `nse_symbol`, `index_level`, `metal_rate`, `fund_portfolio`, and the R2 `market/`
  files production lacked (40). `corp_state` took staging's backfill and symbol times (no NSE re-scrape from 2010) and a
  version bump. Not copied: tracked lists (`tracked_scheme`, `tracked_equity`), scores, `stock_match`, run logs, locks
  and state counters, so production tracks only its own users' funds.
- **Engine start-up** (M17 fixes): the outbound route is registered before `start()`; a container reported as running
  must answer `/health` in 5 s or is replaced; a slot whose engine failed cools down for 10 minutes. Log lines:
  `engine_started`, `engine_start_failed` (with `phase`), `engine_reset`.
- **No workers.dev URL** for production: it would be a copy outside the zone's protections and could be indexed.
- **From India, the zone is served from Marseille** (cf-ray `MRS`, 2026-12-03), while Cloudflare's own site answers
  from Mumbai: the zone's plan routes Indian visitors through Europe. Each D1 query is then a round trip to `apac`.
  This is the path M16's load tests measured, so its polling limit (~400 status polls/s before D1 reports
  "overloaded") holds for Indian users too.

## Restoring the database (D1 Time Travel)

Restore points cover 30 days and include deleted accounts' wrapped keys, which the current `DATA_KEK_V1` still opens
(security audit NV-05; the privacy page says deleted data lasts in restore points for 30 days). Restore only to
recover from an outage, and only the owner restores. **Before** restoring (a restore rolls `audit_event` back too),
save the `user_id`s of the `account_deleted` and `account_erased_inactive` rows in `audit_event` newer than the restore
point. After restoring, and before reopening the app, delete those accounts again.

## Alerts

Each problem writes one structured log line with an `alert` field (`worker/src/lib/alerts.ts`), which Workers Logs
indexes, and posts to the group. A kind is posted at most once every 15 minutes: a per-isolate guard plus a D1
counter. Every occurrence stays in the logs.

| `alert` | Raised when | Extra fields |
|---|---|---|
| `dlq` | A queue message gave up after its retries. The DLQ consumer logs one line per source queue, then acks. | `source` (parse, rebuild, email, market, unknown), `count` |
| `engine_5xx` | The engine answered 5xx, or couldn't be reached after the retries. | `op` (parse, build), `status` or `error` |
| `engine_start` | A container didn't start. | `op`, `error` |
| `d1_overloaded` | D1 refused a query ("overloaded": too many queued). | `where` (api, parse, rebuild, market) |
| `stuck_jobs` | The hourly tmp-sweep finds a parse job still `queued` an hour after its upload. | `count` |
| `email_daily_limit` | Email Service's daily quota is used up (`E_DAILY_LIMIT_EXCEEDED`). Messages are retried. | `code`, `attempts` |
| `email_config` | A sender or account problem that retrying can't fix. The message is dropped. | `code` |
| `nav_fetch` | A scheduled NAV fetch got nothing twice in a row. | `job`, `error_class` |

None of these lines carry IDs, addresses or statement data (plan §0.1).

### Cloudflare's own notifications (usage, budget)

Cloudflare Notifications can call a webhook. `POST /api/hooks/cloudflare` checks the `cf-webhook-auth` secret and
posts the notification's name and text to the group. Anything without the secret gets a 404.

Set up on staging (owner, 2026-12-03; dashboard → account → Manage Account → Notifications, not Cloudflare One):
- **Destination:** webhook "PocketFolio Telegram (staging)", URL `https://staging.pocketfolio.in/api/hooks/cloudflare`,
  secret = `NOTIFY_WEBHOOK_SECRET`.
- **Billing Usage Alerts** to that webhook, at ~80% of what Workers Paid includes each month: D1 rows read 20 billion,
  D1 rows written 40 million, Workers standard requests 8 million, Workers standard CPU 24 million ms, Durable Objects
  requests 800,000, R2 Class A operations 800,000, R2 storage 8 GB.
- **Containers have no usage alert** in Cloudflare (not in the product list). The Billing Budget Alert (total spend)
  is the only spend alarm for them, and it stays email-only (owner's choice).
- **Production (M17):** a second destination, webhook "PocketFolio Telegram (production)", URL
  `https://pocketfolio.in/api/hooks/cloudflare`, secret = `PROD_NOTIFY_WEBHOOK_SECRET` from `worker/.dev.vars`; the
  usage alerts above point to it (they're account-wide, so one set is enough).

## Incoming email → Telegram

Every address `@pocketfolio.in` (support@, grievance@ and the rest) goes to the Worker's `email()` handler
(`worker/src/lib/inbound-email.ts`):
1. **A copy** is forwarded as is to `SUPPORT_FORWARD_TO`. This is the backup, and it holds anything Telegram cuts.
2. **Telegram gets** recipient, sender, Reply-To, To, Cc, date, subject, the attachment list, and the text (an HTML-only
   email is turned into text), across up to 4 messages.
3. **Each attachment** (up to 10, each up to 50 MB) is uploaded to the group as a file (owner's choice, 2026-12-02).
   Users may send statements or screenshots with PANs and holdings, so treat the group as sensitive: only the owner
   in it, and delete files once handled.
4. **Spam guard:** more than 60 emails in an hour go only to the inbox copy.
5. **If neither the copy nor Telegram got the email,** it's rejected, so the sender gets a bounce instead of silence.

The logs carry sizes, counts and outcomes only, never an address, subject or body.

Set up (dashboard → the `pocketfolio.in` zone → Email → Email Routing):
1. **Destination addresses → Add** the `SUPPORT_FORWARD_TO` address and click the link in the verification email.
2. **Routing rules → Catch-all address → Edit:** action "Send to a Worker", Worker `pocketfolio` (production, from
   M17; it was `pocketfolio-staging` before). Turn it on. Remove or point here any custom rule (for example `support@`) that forwards
   elsewhere today, since custom rules win over the catch-all.
3. Send a test email to `support@pocketfolio.in` and check the group and the inbox.

**Privacy:** support emails are now processed by Telegram, outside India. The privacy notice
(`web/src/pages/legal.tsx`) should name Telegram as a service provider for support messages before launch (M17
legal review).

## Product analytics (PostHog)

Owner, 2026-12-04: PostHog Cloud (free plan) for who visits, time on page, which pages and dashboard tabs get used,
heatmaps, and session recordings of the public pages. Cloudflare Web Analytics stays on for page-view counts.
The code is `web/src/lib/analytics.ts` (what's sent, and its limits), `web/src/lib/analytics-url.ts` (address
cleaning) and `worker/src/lib/posthog-relay.ts` (the `/relay/*` proxy).

What PostHog sees: page views as cleaned addresses (no query or fragment; the dashboard is `/app` and `/app/<tab>`),
time on page, scroll depth, and clicks with no text or attributes. Session recordings only on public pages while signed
out (never `/fire` or `/login/verify`), with inputs masked. Nobody is identified, so there's no link to an account.
No visitor IP (the relay doesn't forward it, and GeoIP is off). Do Not Track / Global Privacy Control: not loaded.

Named events (`track()` in `web/src/lib/analytics.ts`; fixed values only, never names, amounts or typed text):
`login_started` (google / email / qr), `statement_upload_started`, `statement_added` (cas / holdings / tradebook),
`statement_queued`, `statement_upload_failed` (the server's error code, `wrong_password` or `network`),
`statement_requested`, `asset_added` (fd / ppf / epf / gold / silver / sgb), `sip_changed` (skip / undo_skip / cancel),
`statement_deleted`, `member_removed`, `fire_plan_saved`, `data_exported`, `account_deleted`, and the install and
launch counts from `api.metric`. Sign-up buttons on public pages carry `cta` (hero / bottom / header / blog / fire) on
their click events. A useful first funnel: `$pageview` on `/` → `cta` click → `login_started` → `statement_added`.

Turning it on (production only; staging and local builds have no key, so nothing loads):
1. **The project** is on PostHog's **US** Cloud (owner, 2026-12-04). `POSTHOG_REGION` in `worker/wrangler.jsonc`
   env.production is `us`; if the project ever moves region, change it to match.
2. **Project settings:** Session replay → on (keep "Mask all inputs" on; network and console capture off). Autocapture
   and heatmaps → on. Web analytics → on. Under IP data capture, turn on "Discard client IP data".
3. **GitHub → repository Settings → Secrets and variables → Actions → Variables:** add `POSTHOG_KEY` = the project's
   API key (`phc_…`; it's public by design, so a variable, not a secret).
4. Run "Deploy production". Then open pocketfolio.in in a normal browser window (not headless: PostHog drops bot
   traffic) and check Activity in PostHog for a `$pageview`.

Free-plan limits: roughly 1M events and 5,000 recordings a month (check posthog.com/pricing for today's numbers). If recordings run out, lower the
sample rate in Session replay settings rather than turning autocapture off.
