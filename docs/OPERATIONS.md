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
- **At M17:** create a production webhook (`https://pocketfolio.in/api/hooks/cloudflare`) and move these alerts to it.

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
2. **Routing rules → Catch-all address → Edit:** action "Send to a Worker", Worker `pocketfolio-staging` (until M17,
   then `pocketfolio`). Turn it on. Remove or point here any custom rule (for example `support@`) that forwards
   elsewhere today, since custom rules win over the catch-all.
3. Send a test email to `support@pocketfolio.in` and check the group and the inbox.

**Privacy:** support emails are now processed by Telegram, outside India. The privacy notice
(`web/src/pages/legal.tsx`) should name Telegram as a service provider for support messages before launch (M17
legal review).
