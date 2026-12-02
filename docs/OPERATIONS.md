# PocketFolio: operations

How the running app tells the owner something is wrong (M16, plan §17 Phase 6). For what to do when it does, see
[INCIDENT_RESPONSE.md](INCIDENT_RESPONSE.md).

## Alerts

The Worker never emails alerts itself, so an alert still arrives when email is what's broken. Each problem writes one
structured log line with an `alert` field (`worker/src/lib/alerts.ts`). Workers Logs indexes it, and a Cloudflare
notification policy emails the owner.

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

### Notification policies (Cloudflare)

M16 creates these through the Cloudflare API, with the address in `ALERT_EMAIL` in `worker/.dev.vars`. If the token
isn't allowed to, make them in the dashboard (Notifications → Add):

1. **Workers Observability → Alert Policy.** In Workers → Observability, save a query on the `pocketfolio`
   (production) and `pocketfolio-staging` Workers with the filter `alert` *exists*, grouped by `alert`. Create an alert on
   it that fires when the count over 5 minutes is ≥ 1, and send it to the owner's email.
2. **Billing Usage Alert,** one per product, at about 80% of what's included each month: container GiB-hours, D1 rows
   read, R2 Class A operations.
3. **Billing Budget Alert** (already set up): total spend.

To check a policy fires: on staging, put a message on `pf-dlq-staging` (Queues → pf-dlq-staging → Send) and wait for
the `dlq` alert.
