# PocketFolio: build milestones

This is the **build order** for [MULTI_USER_LAUNCH_PLAN.md](MULTI_USER_LAUNCH_PLAN.md) (the "plan").
The plan says **what** to build and why. This file says **in which order**, in pieces small enough for one Claude
Code session each. If the two disagree, this file wins for order and scope, and the plan wins for design.

**To start a milestone, the owner says:** `Do the next milestone` (or `Do M7`).

---

## Status

Claude updates this table at the end of every milestone. **The rows are in build order; the numbers are IDs, not
order** (owner, 2026-11-26: M13 moved after M15, and M16 and M17 moved to the end, after M21. Owner, 2026-11-27:
M22–M33 added from the owner's todo; Claude chose their order by ease and dependencies, see "Order notes". Owner,
2026-11-27: M23–M27 and M30 moved after M21, before M16, so the research and the redesign cover every feature. Owner, 2026-11-29: M25 split into
M25a (foundation and landing design) and M25b (landing build and SEO pass), built M25a → M27 → M26 → M25b. Owner,
2026-12-02: M30 moved to right after M17, because the social posts start after the production launch).

| # | Milestone | Plan phase | Status | Date | Commit | Notes |
|---|---|---|---|---|---|---|
| M0 | Repo setup | 0 | done | 2026-11-25 | `1059779` | Branched from `origin/main` (already has bento, PR #1) and cherry-picked the local rename `dd308df`. Local `main` is untouched and still lacks bento. Web build + lint pass; old app starts. CI YAML parses; not yet run on GitHub |
| M1 | Python engine extracted and containerised | 0 | done | 2026-11-25 | `dde3c9d` | 34 synthetic + 7 real-PDF tests pass, incl. parity with the old app on real statements (with and without NAVs). Container: read-only, non-root, /tmp empty, concurrent /parse → 503. `/parse` now takes a raw body (multipart would spool to disk). Large detailed CAMS statement still unmeasured |
| M2 | Worker scaffold and engine pool (local) | 0 | done | 2026-11-25 | `8cb6044` | 21 vitest pass, incl. a real container round trip. `wrangler dev`: `/api/health` → pool → `EngineFast-0` (cold ~1.8 s, warm ~20 ms), container stops after 60 s idle. Plan changes: raw `ctx.container` instead of `@cloudflare/containers`; `durable_object` policy rejects `image`/`instance_type` (now `images` + `start({instance})`); `@cloudflare/vitest-plugin` replaces vitest-pool-workers; Node ≥ 22.12. Later: `/api/health` is public and leases a parse slot, so cache or rate-limit it (M16); engine 1 s recycle gap, so retry on connect error (M7) |
| M3 | Spike: pdf.js pre-check inside a Worker | 0 | done | 2026-11-25 | `e7298d9` | pdf.js 6.5 runs in workerd as is (fake worker through `globalThis.pdfjsWorker`), so no fallback was needed. 15 synthetic + 8 private tests: 4/4 private PDFs agree with the engine on type, password index and PAN. Time in workerd 22–37 ms per check, plus 40–53 ms to load pdf.js once per isolate. A 12 MB / 300-page PDF takes 24 ms with peak RSS +68 MB. Bundle 3.4 MB (685 KB gzipped). Later: re-measure CPU and startup time on Cloudflare (M4); the check copies the bytes, so hold one upload per request and check the size before buffering (M7); `passwordIndex: null` means unencrypted (M7 maps it to `password_source`) |
| M4 | Cloudflare staging and CI | 0–1 | done | 2026-11-25 | `c870438`…PR #3 | `https://staging.pocketfolio.in/api/health` reaches `EngineFast-0` in Cloudflare (cold ~11 s, warm ~0.5 s, of which ~60 ms is the DO + container hop). CI deploy proven on the merge of PR #3: both D1s migrated, deployed, smoke test ok. Created: both staging D1s (`apac`), R2 + `tmp/` 1-day rule, 4 queues + DLQ, Turnstile widget. 5 staging secrets uploaded with the first deploy. `DATA_KEK_V1` and `PAN_PEPPER` are backed up by the owner. `env.staging` + `env.production` in `wrangler.jsonc`, plus a manual production workflow. Fixes: Cloudflare rejects `0` for Sunday in crons (`SUN`). The custom domain answers 403 to GitHub runners (probably Bot Fight Mode), so the CI smoke test uses staging's workers.dev URL (owner's choice). Container placement can't be read, so the §15.1 fallback was taken. Later: re-check bot protection on `/api/*` before launch (M16/M17); re-measure pdf.js CPU on Cloudflare via observability (M7) |
| M5 | Sign-in (Google, magic link, email code) | 1 | done | 2026-11-25 | `8f6a07f` | Owner confirmed on staging: Google sign-in, and the magic link + 6-digit code from a real inbox. Better Auth 1.7.28 on D1. 29 new tests (73 total) pass, incl. link single use + expiry, Google linking to an email user, session revoke, and **0 D1 session queries with a warm cookie cache**. On staging, `scripts/auth-smoke.ts` passes end to end through the real `pf-email-staging` queue and the test sink: code, magic link, same household, single use, sign-out. Google's auth URL accepts the staging client + redirect URI. Changes: household + snapshot moved into `0002_household.sql` (M6 now writes `0003_app.sql`); one email from `POST /api/login/email` (the plugins' send endpoints aren't routed); a one-UPSERT `customStorage` rate limiter; the link opens `/login/verify#token=…`; tokens and codes hashed; Google tokens not stored; `validateSchema: false` (else +1 D1 query per request); `EMAIL_SINK_KEY` required in local + staging only. `/api/portfolio` returns an empty portfolio until M10. Later: delete expired `rate_limit` rows in the cleanup cron (M14); Settings in the avatar menu (M6); privacy/terms links on /login, the session table's IP/UA in the privacy notice, and real `consent_ok` (M14); review the 60/h per-IP email limit and alert on `email_daily_limit` / `email_config_error` logs (M16); CSP for Turnstile (M16); web bundle 918 KB, so code-split (M15) |
| M6 | Tenant data, encryption, members | 2 | done | 2026-11-26 | `7e43206` | 25 new tests (98 total) pass: crypto round trips (JSON gzip flag set, PDF no gzip, no plaintext in raw bytes), AAD tamper/move fails even under the same DEK, KEK V1→V2 rotation with old blobs still opening, crypto-shred empties `h/` + `tmp/` and the rows; isolation: a second account gets 404 on rename/delete of the first's members, the guard rejects foreign member/statement ids, R2 keys carry the session household, same PAN in two households stays separate; quota: 30 parallel takes at limit 20 → exactly 20, all-or-nothing across counters. `GET /api/members` is one D1 batch with a warm cookie cache. Members + Settings pages checked headless at 360 px and desktop, dark and light, 0 page errors. Changes: AAD also covers the 3 header bytes; `Vault.seal/open` instead of `seal(householdId, …)`; errors stay `{ ok: false, code }`; `GET /api/members` returns `{ members }`; `PAN_PEPPER` now a required secret (already on staging). Migration `0003_app.sql` reaches staging D1 with the next merge to `main`. Later: enqueue the rebuild on member delete (M10); `DELETE /api/account` calls `shredHousehold()` and removes user/session rows (M14); delete old `quota` rows in the cleanup cron (M14); fair-use usage, Devices, export and delete-account sections in Settings (M7/M13/M14); `memberInsert()` is ready for `storeStatement` (M7) |
| M7 | Upload, direct path | 2 | done (staging check passed after the M6–M8 merge, PR #5, 2026-11-26) | 2026-11-26 | `afc4fc0` | 35 new tests (133 total) pass: 31 on synthetic PDFs with a fake engine cover the §16 Upload, Pre-check and No-PAN rows (wrong password then a candidate, PAN mismatch, 409 also while queued, non-PDF, > 10 MB, every quota → 429, no empty member after a failed parse, only the verified password reaches the engine, 300 pages, member cap before the engine). 4 private statements go through the real engine container (0.7–3.0 s per upload): one sealed blob, nothing in `tmp/`, no plaintext in a raw read, 409 on re-upload, re-filed by the member's PAN with no password. Dialog and Members checked headless at 360 px and desktop, dark and light, 0 page errors. Staging items wait for the merge: `node scripts/upload-smoke.ts https://staging.pocketfolio.in` uploads a private PDF, checks R2 through the Cloudflare API (one blob, empty `tmp/`, no plaintext), then deletes it (dry run on today's staging: sign-in and R2 API ok). Changes: engine `/parse` returns `version`; `201` also returns `member`; a busy pool answers `503 busy` until M8; new codes `not_pdf`, `file_too_large`, `pan_mismatch`, `jobs_limit`, `too_many_failures`; the first password prompt doesn't count as a failure; Members shows "holdings" (CDSL statements include stocks); CDSL OTP tab is "Coming soon". Later: park on busy, and `parse_job.password_source` has no value for an unencrypted PDF (M8); enqueue the rebuild on upload and statement delete (M10); re-measure pdf.js CPU on Cloudflare from the staging run's observability; the Request tab still posts to the removed `/api/kfintech/request`, and no milestone builds `POST /api/kfintech/guide` (D9), which is what writes pending passwords |
| M8 | Upload, queued path | 2 | done | 2026-11-26 | `1b43607`…PR #5 | Staging (PR #5 merged by Claude on the owner's instruction, CI deploy green): D1 `app/0003`, `app/0004`, `market/0001` applied; `pf-parse-staging` consumer and the `15 * * * *` tmp-sweep cron registered; `/api/health` ok; `scripts/upload-smoke.ts` on staging.pocketfolio.in passes 14/14 (one sealed blob, nothing in `tmp/`, no plaintext in a raw read, duplicate 409, deleted after). The queued path isn't forced on staging (60 slots); it's covered by the local tests and the M16 load test. 25 new tests (158 total) pass. `test/jobs.test.ts` (16) runs the §16 Queued-upload rows with the real EnginePool forced to 0 free slots: 202 with position + ETA, the `tmp/` object sealed (no `%PDF` in a raw read), gone after processing with `blob_key` NULL, cancel deletes it, a job older than 24 h is swept, lost messages re-sent once, account deletion empties `tmp/`, parked-PDF cap → 503 with nothing stored, open-jobs cap held inside the park batch, engine crash retried to 3 attempts, and one upload through the real pf-parse queue. 6 new EnginePool tests. 4 private statements go through the queued path on the real engine (consumer 0.35–1.7 s each, `tmp/` empty after). Dialog queued state, Processing list and the failed-upload toast checked headless at 360 px and desktop, dark and light, 0 page errors. Changes: migration `0004_parse_job.sql` rebuilds `parse_job` (`password_source` gains `none`; adds `user_id`, `pending_pan_hmac`, `pdf_bytes`, `updated_at`); slot waits re-send a fresh delayed message instead of `msg.retry()` (retries are capped and the docs don't say retry() is exempt), delay ≈ ETA/2, 5–60 s; the pool keeps a queued job's ticket across waits; the upload quota is taken at park time; `503 queue_full` over the parked-PDF cap; `DELETE /api/jobs/:id` also dismisses finished jobs, `409 job_running` while parsing; engine client split into `acquire` / `parse(lease)` / `release`. Later: enqueue the rebuild when a queued job is stored (M10); delete finished `parse_job` rows after 7 days in `cleanup` (M14); in the load test, check ETA ±50%, the pool's request rate under a burst (slot waits + polling) and fairness, since a freed slot goes to whoever asks first, not the lowest ticket (M16); nothing consumes `pf-dlq` (tmp-sweep re-sends within the hour); a member delete leaves the parked counter high until the hourly recount; the failed-upload toast reads `/api/jobs` on each signed-in page load |
| M9 | NAV store (market data) | 3 | done (on staging; nightly NAV ingest runs there, M10's staging checks used it) | 2026-11-26 | `95e7b1f` | 36 new tests (194 total) pass. `test/amfi.test.ts` (14) parses excerpts of the real public files fetched today (NAVAll, a 1-day and a 3-month history report, mfapi; committed byte for byte with CRLF): section headers, `-` and empty ISINs, stale dates, N.A./0/negative/bad/future values, HTML instead of a report. `test/nav.test.ts` (22) covers the §16 NAV-ingest row: a re-run of the real file inserts 0 rows and rewrites 0 schemes; partial nights move `market_day` (30 → 49 → 50 of 50, final once at 98%); the 10:00 IST run makes the night final; backfill falls back to AMFI history in ≤ 90-day chunks for the AMC (`mf=28`) when mfapi fails or returns no data; failed on the 5th attempt; nav-repair picks full days with gaps and missed weekdays, not holidays or weekends; anomalies; R2 series; `/api/market/status` (public, 5 min cache); both crons. `wrangler dev` on the live files: 14,240 NAV rows and 14,481 schemes in 1.8 s, re-run 0 rows in 0.8 s; the benchmark backfilled 3,419 rows from mfapi and its R2 series was written. Real staging D1 takes a 52 KB + 98 KB `json_each` parameter in one statement (0.7 ms). Read replication turned on for `pocketfolio-market-staging` (API). ✅ VERIFY: history report range limit 107–153 days (refused = HTML with 200), 83 AMC ids (`src/market/amc-ids.ts`), `withSession` constraint names. Findings: NAVAll moved to portal.amfiindia.com (302); 24-Nov was a market holiday, which explains the plan's "714 rows at 23:24" (holiday and weekend dates carry only daily-NAV funds, ~5%); 241 NAVs of `0` are dropped; mfapi answers an unknown code with 200 and no data. Changes: rows go in as one JSON array per statement (`json_each`, 2,000 NAV rows) instead of 30 bound rows, so a night is one batch and the queue split isn't needed; new tables `nav_anomaly`, `nav_run`; R2 series use ISO dates; logs never carry scheme codes (they could tie an upload to a fund); `test/no-market-network.ts` blocks mfapi/AMFI in tests; uploads now resolve CDSL ISINs to codes and send one backfill per new code with its first transaction date. Fixed (from M8): `export const TMP_SWEEP_CRON` in `src/index.ts` stopped `wrangler dev` from starting (workerd refuses non-handler exports); moved to `src/lib/jobs.ts`. Staging: after the owner merges and CI deploys (applies `market/0002`), and one night of runs, `node scripts/nav-check.ts` must pass (carried into M10's Done when). Later: `marketHooks.onFinal` → snapshot-prebuild, skipping low-coverage weekend/holiday dates, which the 10:00 run also makes final (M10); the engine reads `market/nav/{code}.json` (M10); the "NAVs updating" hint from `/api/market/status` (M10); daily returns must expect liquid-fund NAVs on holidays and read `nav_anomaly` (M12); delete `nav_run` rows older than 90 days in cleanup (M14); alert on `nav_fetch_alert` and measure the `nav` table size after a month (M16); read replication on the production market DB (M17); a later statement with an earlier first transaction doesn't extend a finished `amfi_history` backfill |
| M10 | Snapshots and the live dashboard | 3 | done (staging checks passed 2026-11-26; the status fix below is on staging too) | 2026-11-26 | `72ef4be`, `a3c2323` | Local Done-when items pass. **Parity:** the private statements uploaded through the Worker (real `/parse`), built by the pf-rebuild consumer on a real EngineBatch container and served by `GET /api/portfolio` equal the old app's `/api/portfolio` with 0 differing paths (3 members, 14 holdings, 20 NAV series, build 2.0 s). The engine build gives the same 0 differing paths. Then `app/`, `parse.py`, `static/` and `requirements.txt` were deleted and the README Run section rewritten. 26 new Worker tests (220 total) and 9 new engine tests (43 in CI; 50/50 with private PDFs before the deletion) pass. `test/snapshot.test.ts` (24) covers the §16 Jobs rows: **4 uploads in 5 s → 1 build** (four 10 s debounced messages: built, current, current, current); **the older-build race** (the newer pointer stays, the older blob is deleted); concurrent same-input claim; idempotent re-delivery; failure keeps the previous snapshot and retries 3×; slot wait with a ticket; delete last statement → empty; rename/delete triggers; queued job → rebuild; backfill-pending codes sent as `refresh` with 2-min follow-ups; **stale snapshot served (`X-Snapshot-Stale`) then rebuilt**; lazy rebuild once per stale period, held back 10 min after a failure; tenant isolation; status `pending`/`building`/`ready` with `Retry-After`; prebuild once per date for households active in 7 days, skipping weekend/holiday finals; a rebuild right after finality reads the fresh day state. `GET /api/portfolio` is 1 D1 query with a warm cookie cache. ✅ VERIFY gzip passthrough: with `encodeBody: "manual"` the bytes on the wire match the Worker's (same SHA-256, `wrangler dev` + curl). Without it, workerd gzips again. Web: onboarding bento, a building state, the "Updating to today's NAV…" banner and a "NAVs still coming in" hint (M9 Later), and upload progress (uploading → reading statement → updating dashboard, status polling with Retry-After). Checked headless at 360 px and desktop, dark and light: 20 runs, 0 page errors, new touch targets 44 px. No sandbox notice was left in `web/` (it was in the deleted `static/`). **Changes:** the engine reads NAVs through `ctx.container.interceptOutboundHttp("market.internal", MarketGateway)` (R2 `market/nav/*`, read-only), not the S3 API. The container stays offline and gets no R2 keys, and the `R2_MARKET_READONLY_*` secrets are unused (the owner may revoke that token). Interception verified with a real container in vitest. The engine cache key is `(code, nav_key)`, not `(code, market_date)`; nav_key is date, final and coverage. The lease is taken before the claim. Snapshot keys are `{inputs_hash}-{8 hex}.bin`. `/build` answers `format: "gzip"` with the snapshot bytes. The consumer reads market status fresh, not from the edge cache. Migration `app/0005_snapshot.sql` (`requested_at`, `checked_at`, `failed_at`, `prebuild_run`). A member name equal to the statement holder name is sent as null, so the engine title-cases it as the old app did. Test guard `test/no-rebuild-queue.ts`. **Staging, after the merge** (CI applies `app/0005`): (1) ✅ carried from M9, 2026-11-26: `node scripts/nav-check.ts` passes, all 7 checks. Instead of waiting for the night, the 10:00 IST nav-ingest (`30 4 * * *`) was run twice with the deployed commit's code under `wrangler dev`, with remote bindings to staging: 14,240 NAVs and 14,481 schemes, then 0 rows on the re-run; 25-Nov is final (8,698 schemes). The run's queue sends didn't arrive, because remote queue producer bindings under `wrangler dev` deliver nothing (the queue analytics show 0 operations). So the 3 backfills were re-sent through the Queues REST API; the deployed consumer finished them (3/3) and wrote their R2 series. (2) + (3) ✅ `node scripts/upload-smoke.ts https://staging.pocketfolio.in` (now with snapshot checks) uploads one private statement, and the snapshot is `ready` about 28 s later (10 s debounce plus a cold EngineBatch start on Cloudflare). The checks: one sealed snapshot blob, no plaintext in it; the raw `GET /api/portfolio` has `Content-Encoding: gzip`, starts `1f 8b`, and one gunzip gives the JSON; the benchmark and fund returns are present for both holdings, so the Cloudflare container read the R2 series through `market.internal`; without gzip it's plain JSON. After the delete, staging R2 `h/` is empty. **Fixed after the staging run:** right after the last statement is deleted, status said `empty` and `GET /api/portfolio` could serve the old snapshot until the rebuild emptied it (10–30 s). A due rebuild now counts as `pending` whenever a blob exists, and with no statements the empty portfolio is served (test added). Later: delete the old blob's `daily/` cache entries on pointer switch (M12); the prebuild household scan and the nightly drain rate (M16 load test, 5,000 households); a lease leaks until expiry (120 s) if the claim query throws; root `.env.example` still lists the old app's keys (owner's call; `BHARATSTOCK_API_KEY` moves to `.dev.vars` in M11); `test/tenant.test.ts` member order is flaky when two members get the same `created_at` ms (pre-existing) |
| M11 | Stocks inside funds (BharatStock fallback job) | 3 | done (on staging 2026-11-26, PR #8) | 2026-11-26 | `1e2509a`…PR #8 | Owner confirmed cloud use (50 calls/day); the key was copied from the root `.env` into `worker/.dev.vars` without being printed. 21 new Worker tests (242 total, 241 pass + the opt-in live one) and 5 new engine tests (46 pass) pass. `test/stocks.test.ts` runs a synthetic BharatStock in the real response shape. **Equity funds in a test household get holdings:** build → the engine names its equity funds → `stock_match` → `stocks` job → `fund_portfolio` + R2 `market/holdings/{isin}/{month}.json` → the follow-up build has them, and no more follow-ups. **The budget stops at the limit** (limit 3 → exactly 3 calls; 3 parallel passes at limit 5 → 5), continues the next UTC day, and a 429 spends the rest of the day. Also covered: direct and regular plans share one fetch, paging at 100, refetch only on a newer coverage month (an empty newest month falls back to the one before), fund-of-funds look-through, unmatched retried after 30 days, 4xx skips the fund for a day, 5xx retries the message, single flight with one more pass on a request mid-run, lost-message resend, no key = off, and the stocks version in the inputs hash. **Live check** (`BHARATSTOCK_LIVE=1`; synthetic household, one real public fund, real EngineBatch container, real API): 5 paid calls, 2 job rounds, 145 holdings (100% of the fund), look-through 1, month 2026-10, nothing pending. M10 parity still 0 differing paths. ✅ VERIFY: the BharatStock API fields match the old app; `page_size` max 100 (422 above); coverage is free and keyless. **Changes:** the Worker doesn't classify funds: `/build` returns `X-Engine-Stocks-Want` ([isin, display name], equity plus one level of fund-of-funds), and matching uses that name, as the old app did. The budget counts UTC days (the provider's) via the new `QuotaSpec.utc`. The cron is daily `0 4 * * *` (09:30 IST) instead of `0 5 10-20 * *`, until M18 brings the monthly scrape back. New tables: `stock_match`, `stock_coverage`, `job_lock`, `stock_state`. SNAPSHOT_VERSION 2 (every snapshot rebuilds once after deploy). `BHARATSTOCK_API_KEY` is an optional secret (not in `secrets.required`). The parity expectation now has stocks enabled (tests have a test key). **Staging** (on the owner's instruction: Claude put the secret on staging from `.dev.vars` over stdin, then merged PR #8; CI deploy green): `market/0003` applied (job_lock row, `stock_state` 0), the `0 4 * * *` cron registered, `/api/health` ok. One `stocks` message sent through the Queues API ran on the deployed consumer: it claimed and released the lock and stored BharatStock's free coverage list (82 fund houses), with no wanted funds yet, so 0 paid calls. The first real upload on staging will exercise the paid path. Later: the Worker reads ~1 R2 blob per held equity fund per build, so an engine-side cache through `market.internal` if the nightly prebuild makes that costly (M16); delete `stock_match` rows unwanted for 90 days and their blobs and `fund_portfolio` rows in cleanup (M14); alert when the budget runs out on consecutive days (M16); M18 restores the monthly scrape cron and fetches from BharatStock only when no `amc` row exists after day 15; root `.env.example` still lists the old app's keys (owner's call) |
| M12 | Daily returns | 3b | done (staging verified 2026-11-26, PRs #9 and #10) | 2026-11-26 | `529f5d5`, `db7f4fb`, PR #9 `02c10f9`, PR #10 `7955137` | Done-when items pass. **Golden tests:** `test/daily.test.ts` (19) works `dailySeries()` out by hand. Day change for a two-fund household: Tue +₹15 / +1.2%, Wed −₹2.50 / −0.1976%. A purchase or a redemption mid-window is not a gain or loss, and estimated SIP units count from the day after allotment. Weekends and holidays give no point, and a liquid fund's holiday NAV rolls into the next market day. Partial coverage shows "1 of 2". An IDCW payout is added back; an unexplained `nav_anomaly` move is left out and flagged. Also covered: the CDSL-only `units_exact=false` note, ETFs/shares excluded, the member filter. Endpoint: the hand calculation through the real pf-rebuild consumer, cache hit, a new NAV day uses a new key, the rebuild deletes the old inputs' entries, partial coverage fresh for 30 min only, member 404 across households, bad `days` → 400, sealed blob. **Measured** (vitest/workerd): cached p95 3 ms (50-fund household, ~19k NAV rows; uncached 57 ms). A cached call does no MARKET read. Totals after the follow-up: Worker 268 pass + 1 opt-in skipped (269); engine 68 pass (+4/4 private parse with the test password). The M10 parity on the private statements still has 0 differing paths (3 members, 14 holdings). Private engine build, counts only: 22 holdings, 22 coded, 14 exact timelines, 6 active SIPs, all with a next run date on or after today. **Owner additions (2026-11-26, in scope by request):** (1) returns from the last statement: holdings are valued at the latest NAV, and active SIPs are estimated after the statement date (mandate day, units at the run day's NAV after stamp duty) into units, invested, XIRR flows, activity and the month-end chart. A newer statement replaces them. The UI never asks for a new upload. (2) Broker-style run days and statuses. ✅ AMFI Annexure A2 (NACH: debit T, allot T) and KFintech's SIP TAT (NACH T+1/T+2): a due date on a weekend or holiday runs the next business day. An instalment is "In progress" from T until T+2 business days, then "Done". Shown as "Moved from 24 Nov (market holiday)" and "In progress · debited 25 Nov · units by 27 Nov" on the overview, SIP page, fund dialog and transactions. Engine `projection.py` and `holidays.py`. Snapshot fields: `statement`, `estimated`, `amfi_code`, `units_timeline`, `units_exact`, `payouts` per holding; `statement_total`, `value_date`, `estimated` per member; `sip_day`, `next_due`, `next_moved`, `latest` per SIP. SNAPSHOT_VERSION 3. ✗ Correction: a version bump alone did **not** rebuild existing snapshots. A snapshot rebuilt only on a new market day or a statement change, so the owner kept seeing the pre-M12 dashboard (no estimated 24 Nov SIP; next SIP "25 Dec" from the old last + 30 days). Fixed in PR #12: `snapshot.version` (`app/0007`) makes an older-version snapshot stale, so the first read after a deploy rebuilds it, and the consumer never calls it current. Web: the Today tile (4 bento tiles now), a sortable 1D column (under the value on mobile), the Daily returns panel (1M/3M/1Y, bars, calendar heatmap, best/worst/% up, honesty note), and the value date in the hero. Checked headless at 360 px and 1280 px, dark and light, on two synthetic households: 8 runs, 0 page errors. **Changes from the plan:** market days come from the household's funds (>½ of the funds alive have a NAV), since `market_day` only keeps recent dates; one `json_each` NAV query instead of ≤ 90-code chunks; the cache write is awaited, not `waitUntil`; `by_fund` covers only funds updated on the latest day; a cached hit skips the member check (its key can only exist after one). **Follow-up, same day (owner decisions):** (a) no time cap on estimates; instead, as at brokers, **skip the next instalment** (one per SIP, undoable) or **cancel a SIP** for good after a confirmation. Both are recorded for PocketFolio only, and the dialog says it doesn't cancel with the broker. Stored sealed in `sip_override` (`app/0006`), sent to `/build` as `overrides`, part of the inputs hash; a newer statement showing instalments after a cancel wins. (b) **Holiday job:** ✅ Upstox's public market-holidays API lists the 2026 NSE closures (16), matching the NAV store, except 31 Mar (year end: NAVs published, exchange closed). `refreshHolidays` rides the daily `0 4 * * *` cron and fetches weekly into `market_holiday` (`market/0004`); builds send the dates, and the engine falls back to its own 2026 list. Tests: `test/sips.test.ts` (8): the real 2026 answer parsed, weekly fetch, failure keeps dates and retries, a dropped holiday goes, skip/undo/one-per-SIP, cancel needs confirm, is final and blocks skips, 404 across households, bad dates/ISINs 400, sealed storage, build gets overrides and holidays, a change rebuilds, member delete cascades. Engine +7 (skip, past skip, cancel, statement beats cancel, Worker holidays, bad overrides, `/build` overrides). UI checked headless at 360 px and 1280 px: menu (44 px target), skip, cancel dialog, skipped and cancelled states, 0 page errors. Fixed in the check: a malformed `/daily` answer could crash the dashboard (now treated as unavailable). **Staging (PRs #9 and #10 merged by Claude on the owner's instruction; CI deploy green, `app/0006` and `market/0004` applied):** `node scripts/upload-smoke.ts https://staging.pocketfolio.in` with a private statement that has active SIPs passes 43/43. Results: 8 funds revalued to the latest NAV; 6 active SIPs with next runs from today, 3 of them moved for a weekend or holiday; 3 estimated instalments, all in progress (the 24 Nov holiday instalment); `/daily` miss then hit, 21 points, coverage 8/8; skip → rebuild → undo → rebuild → cancel (400 without confirm) → rebuild → cancelled; cleanup removes the statement, snapshot, daily cache and member. The holiday job ran against staging (deployed code, scratch Worker): Upstox answered, 16 rows stored, 25 Dec 2026 the one ahead. **Found on staging and fixed (PR #10):** a cached `/daily` call paid ~250 ms for the R2 read, so the sealed blob is now also in the edge cache. The endpoint's own work is now 4 ms p50, and `Server-Timing` reports the phases. The remaining ~220 ms is the D1 snapshot-row read every signed-in endpoint makes; this machine reaches Cloudflare through Marseille (MRS) while the staging D1 is in APAC. Also: a network timeout ended one smoke run before its cleanup, which stranded a statement on staging. It was deleted through the API, along with members left by earlier runs, and the script now retries network errors and cleans up if it crashes. **Owner check after PR #12:** three SIPs showed the next run on 21 Dec (moved from the 20th) instead of 24 Dec. Their mandate moved from the 20th to the 24th in June, and the "most common day over 12 instalments" rule still picked the 20th, so their 24 Nov instalments weren't estimated. Fixed in PR #13: the mandate day is the one the latest run of instalments agrees on (each instalment allows its own date or a weekend/holiday before it). SNAPSHOT_VERSION 4. Checked on the owner's statement (counts only): 6/6 SIPs on the 24th, next run 24 Dec, 6 November instalments estimated. Later: measure signed-in latency from India and consider app-DB read replicas or Smart Placement for the per-request D1 read (M16); `GET /api/portfolio` reads the snapshot from R2 on every call, so edge-cache it too (M16); delete `sip_override` skips older than the newest statement in cleanup (M14); alert when the holiday fetch fails for a week (M16); re-measure `/daily` on Cloudflare in the M16 load test; the tax figures (`tax`, harvest) stay as of the statement; "Invested via these SIPs" on the SIP page counts statement instalments only; a dashboard left open past `units_by` only flips "In progress" → "Done" on the next load |
| M14 | Privacy and compliance | 5 | done (lawyer review deferred ~6 months, owner 2026-11-26) | 2026-11-26 | `2d00821`, `9638cfc` + docs | Done-when items pass. **A deleted account leaves no rows, no R2 objects and no DEK:** `test/privacy.test.ts` deletes a household with members, statements, a parked PDF (`tmp/`), a snapshot blob, a SIP change, a pending password, an export quota row, an unused sign-in code and link, the per-address rate-limit row and a second signed-in device, then scans **every table and column** of the app D1 for the user id, household id and email: only `audit_event` remains (ids, event, country, UA hash; kept 400 days for DPDP Rule 6/8(3), plus an `account_deleted` row). `h/` and `tmp/` are empty, the household row (DEK) is gone, the other household is untouched, cookies are cleared, the second device gets 401, the confirmation email is sent. The inactivity erasure passes the same scan. **Export contains all the user's data and nothing else:** members with decrypted names and PANs, every statement's parsed JSON, SIP changes, sessions (IP, UA), consents, sign-in methods, the security log; no other household's values, no `dek_wrapped`/`pan_hmac`/`blob_key`/`content_hash`/`sip_key`/token, 3 a day (429 `export_limit`). 12 new tests; Worker 283 total (282 pass + the opt-in live one skipped); engine 70 pass (6 private skipped, no engine change). Typecheck and lint clean. **Consent gating:** `requireSession()` gates by default (403 `consent_required`); `/me`, `/consent`, export and delete opt out. A consented request makes **0** consent queries (cookie cache, tested); consent from another device counts at once (one D1 check). The test sign-in helper accepts the notice. Web: consent screen (18+ box), `/privacy`, `/terms` ("Not investment advice"), `/security`, Settings → Download my data / Delete account (typed `DELETE`; past 10 min the dialog signs out and back in, then reopens), legal footer on every page incl. /login, "deleted" notice on /login, tax disclaimer in the fund dialog. Headless at 360 px and 1280 px, dark and light: 124 checks, 0 page errors (no overflow, 44 px targets, footer above the bottom nav). `docs/INCIDENT_RESPONSE.md` written; README Privacy rewritten. ✅ VERIFY (plan §12): the fixed 3-year inactivity period of Rule 8 + Third Schedule binds only large e-commerce, social media and gaming platforms; others erase when the purpose is no longer served, so any period ≥ the law's is a policy choice. **Owner, mid-milestone: inactivity is 3 years** (not 12 months); notice email, erasure ≥ 48 h later unless the user signs in or uses the app (the daily session refresh stamps `last_active_at`, tested). Source: DSCI FAQ and the MeitY/PIB summary; the gazette text wasn't readable, so the lawyer confirms. **Cleanup cron** (`0 21 * * *`) also does the earlier Later items: `rate_limit` (M5), `quota` (M6), finished `parse_job` after 7 days (M8), `nav_run` after 90 days (M9), `stock_match` unwanted 90 days with their holdings (M11), SIP skips older than the newest statement (M12), plus expired sessions/verifications, `tracked_scheme` unseen 90 days, `audit_event` > 400 days. Migration `app/0008_privacy.sql` (`household.inactivity_notice_at`, two indexes) reaches staging with the next merge. `scripts/auth-smoke.ts` and `upload-smoke.ts` now accept the notice (auth-smoke also checks the 403 before it). **Placeholders (owner):** legal entity name, grievance officer name and email, jurisdiction in `web/src/lib/legal.ts` (`placeholders: false` removes the draft banner), and the contacts in `docs/INCIDENT_RESPONSE.md`. Later: lawyer review of the pages, the notice and the incident plan (M17), incl. CERT-In's 180-day log retention; staging after the merge: `auth-smoke.ts` and `upload-smoke.ts`, and one export + delete by hand; a deleted account's other devices keep a valid cookie cache ≤ 5 min (data routes find nothing; `/me` answers 401); re-sign-in through the emailed link lands on `/`, not back in Settings (Google and the code keep `next`); `PAN_PEPPER` rotation needs a re-hash migration (INCIDENT_RESPONSE §4); `/api/me` `limits`/`usage` and Settings fair-use usage still unbuilt; the tax-harvest and health-check panels need the inline disclaimer when they're built |
| M15 | Installable app (PWA) | 5b | done (owner did the device checks on staging, 2026-12-01) | 2026-11-27 | `fce43c9` + docs | Local Done-when items pass. **Installable:** CDP `Page.getInstallabilityErrors` empty in a normal profile, and Chrome for Testing fired a real `beforeinstallprompt` on the built app. Manifest parses with 0 errors. `wrangler dev` serves the manifest as `application/manifest+json` and `sw.js` with `no-cache` (`web/public/_headers`). **No API data cached:** after visiting every tab, Settings and Members, Cache Storage holds the 33-entry app shell, no `/api/` entry and no IndexedDB. **Prompt rules:** `web/src/lib/install.test.ts` has 26 unit tests. A headless run of the built app with its SW and a mock API passes 33/33 checks: not before sign-in, not on first arrival, not when launched from the app, not within 14 days of a dismissal, not after 3; shows on a later day; Install calls the browser prompt; appinstalled → toast; the iPhone sheet in both themes, the Android sheet and the desktop card; webview → no auto prompt; Settings → Install; offline → shell + offline panel, then reload when back; theme-color follows the toggle; launch and install counters reach `/api/metrics`. Worker 286 pass + 1 skipped (4 new metrics tests). Web build, lint (no new warnings) and typecheck pass. ✅ VERIFY: Chrome criteria, iOS 26 Share wording (⋯ → Share), iOS cookie split; see plan §13A. Changes: real theme colours `#0A0C14` / `#F2F3F7` (plan had others); status-bar style `default`; CSP lines wait for M16 (there is no CSP yet); pages code-split (login now loads 346 KB, not 918 KB; the dashboard chunk is 505 KB, mostly recharts). **Owner, after the next deploy to staging:** install on Android Chrome (+ both shortcuts), desktop Chrome and Edge, iPhone Safari (email-code sign-in inside the app; check safe areas and status bar in both themes) and macOS Safari; check DevTools → Application → Cache Storage. Later: split recharts out of the dashboard chunk (M16) |
| M22 | Reject disposable email addresses | 1b | done (on staging since PR #17, 2026-11-27) | 2026-11-27 | `c9e607e` | 9 new tests (295 pass + 1 opt-in skipped). `test/disposable.test.ts` covers a listed domain, a listed subdomain, mixed case (all `400 disposable_email`, Turnstile not called, nothing queued, log has the code only), no rate-limit rows used on refusal, an existing user on a listed domain (still emailed), an unlisted domain, and the test sink. The list is `disposable-email-domains-js` 2.4.0 (CC0, 10,455 domains). `/login` copy checked headless at 360 px and 1280 px against local `wrangler dev`: the message shows, no overflow, 0 page errors. One run of the full suite had a timing flake in `tenant.test.ts` ("newest first"); it passed alone and on the next full run |
| M13 | QR device login | 4 | done (on staging 2026-11-27, PR #17; owner checked phone-to-desktop linking on staging, 2026-12-01) | 2026-11-27 | `51be1d5` | 22 new worker tests (317 pass, 1 skipped) and 9 new web tests (35 pass). The QR auth tests in §16 pass: approve, deny, expired, reuse, approve while signed out, another account's claim; the new session has the approver's user and household, no user row, no email, and the notice shows once per other device. The plan's VERIFY items are resolved: no extra-field hook, so the side table is used, and the token endpoint sets no cookie, so a plugin after-hook sets the normal cookie and the token never reaches JS. `/api/devices` replaces Better Auth's `list-sessions` and `revoke-*`, which are no longer routed. Headless UI checked at 360/1280 px in dark and light. Later: `tenant.test.ts` 'lists … newest first' is an existing flaky test (two members created in the same ms sort by random id). The privacy notice's 'network address' wording covers the approximate city; owner to decide if it should say 'city' explicitly (needs a notice version bump). |
| M18 | AMC disclosure scraper | 7 | done (on staging since PR #18, 2026-11-27; the 80% target is not met yet and waits for the staging check and rollout step 3, see notes) | 2026-11-27 | `9c108ac` | Built and tested; **Done when not met yet** (staging: 2 of 8 wanted funds under active adapters, 25%). **Design change:** the engine still never calls out. Adapters are split into a Worker `discover` (`src/market/amc/<slug>.ts`) and engine parsing (`engine/engine/amc`, `POST /stocks/parse`). The Worker downloads politely (`AmcFetcher`: robots.txt, ≥ 1 s per host, adapter hosts only, 48 MB cap, bot wall → `blocked`), so EngineBatch keeps no internet. **Adapters:** 10 written. 6 active, checked live on October 2026 with every scheme 95–105%: SBI 119 schemes, ICICI 151, UTI 85, ABSL 106, Mirae 101 (per-scheme files; only wanted ones are fetched), PPFAS 7. 4 `blocked`, so their funds go to BharatStock: HDFC (Akamai wall), Kotak (Radware wall), Nippon (robots.txt disallows the files folder), Axis (robots.txt disallows `/cms/`). **Terms ⚠️:** 6 of 10 restrict commercial use or reuse without written consent (PPFAS, HDFC, Axis, ABSL, Mirae, and Kotak by group policy; ICICI has a narrower clause). Owner, 2026-11-27: scrape all and accept the risk, so `AMC_SCRAPERS` is `"all"` everywhere. **Job:** daily cron `0 2 * * *` plus builds send one `amc` message (single-flight); the target month is the previous one (IST); each AMC runs once a month and is retried daily until published; `scrape_run` gets every outcome. **Fallback:** BharatStock skips AMC-covered funds; from day 15 it takes funds with no AMC data for the month, and at once any fund the AMC tried and found nothing for. An AMC row replaces a BharatStock row for the same month. Migration `market/0005_amc.sql`. Deps: python-calamine, openpyxl. Tests: engine 87 passed, 6 skipped; worker 334 passed, 1 skipped (17 new in `test/amc.test.ts`); typecheck and lint clean. Dev CLIs: `npx tsx scripts/amc-live.ts <slug> <YYYY-MM> [dir]`, `uv run python -m engine.amc.cli <slug> <files>`. **Follow-up (owner, 2026-11-27):** mfforecast on RapidAPI added as the last fallback after BharatStock (`src/market/mfforecast.ts`, migration `market/0006`; limits verified: 500,000 a month in RapidAPI's headers, 1,000 an hour on mfforecast's page; we use 900 an hour and 450,000 a month). The optional secret `RAPIDAPI_KEY` was copied from the root `.env` into `worker/.dev.vars`; staging and production still need `wrangler secret put RAPIDAPI_KEY`. 6 new tests (worker 340 passed, 1 skipped). Later: adapters for the 2 other fund houses on staging (rollout step 3); delete `scrape_run` rows older than 400 days in cleanup; alert on an AMC failing 3 runs in a row (M16); a staging run to see whether Cloudflare egress meets bot walls the laptop didn't |
| M19 | Manual assets: FD, PPF, EPF | 8 | done (on staging since PR #18, 2026-11-27) | 2026-11-27 | `c8256aa` + docs | Built to plan §21.12 (D28); choices where it left room are under "As built" there. 14 golden calculator tests, 10 API tests (CRUD, isolation 404s, D1 scan for plaintext, limits, member cascade, export, account deletion), 2 web tests (Overall XIRR); worker 364 pass / 1 skipped, web 37 pass. Screens checked headless at 360 px and 1440 px, dark and light, with synthetic data: 0 page errors, no overflow. Later: the allocation colours for FD/PPF/EPF are close in tone (existing tokens only), for M24 Follow-up (owner, 2026-11-27): a KFintech/CAMS statement with fully redeemed funds showed no value chart (only held funds were backfilled). Sold funds now get a one-time NAV backfill (not tracked), the build waits for it, and meanwhile those months use the statement's own NAVs with an "Enriching your chart" note |
| M29 | Gold and silver (physical, SGB) | 8 | done (on staging since PR #18, 2026-11-27; rates fill in after the first nightly ingest backfills the reference ETFs; owner checked on staging, 2026-12-01) | 2026-11-27 | `9d30167` | Built to plan §21.5 (owner decisions 2026-11-27: ETF NAVs anchored to IBJA via RBI SGB prices, statement SGBs auto-detected, series list, gold ETFs stay put); "As built" there. ⚠️ VERIFY done: IBJA API is paid and asks valuers to subscribe, so not used. Derived rate vs 291 days of IBJA closes: gold median 0.10 % off, silver 0.18 %. Worker 390 tests (389 pass + 1 skipped; a devices test times out only under full-suite load, passes alone with and without this change), web 42 pass. Screens checked headless at 360 px and 1440 px, dark and light, synthetic data: 0 page errors, no overflow. Ops: anchors updated by hand quarterly (M16 checklist) |
| M20 | Stock and ETF prices | 8 | done (on staging since PR #22, 2026-11-27; Upstox's OK received, owner 2026-12-01, so it may run in production) | 2026-11-27 | `f74adf8`, `a57e63c` | Built to plan §10.4.5. **Source changed:** NSE/BSE refuse automated clients (NSE drops the connection, BSE answers 403), so prices come from Upstox's public candle API by ISIN (owner's choice, 2026-11-27). Its terms for commercial use are unclear, so Upstox's written OK (or a licensed feed) is now an M17 owner item. ETFs were already at their AMFI NAV (CDSL tags INF ISINs as funds); M20 adds shares and bonds. Tests: engine 91 pass + 6 private skipped (golden: the synthetic share revalued from ₹1,500 to the 24 Nov close); worker 406 pass + 1 opt-in skipped, incl. 12 in `test/prices.test.ts` (saved Upstox answers: parse, a re-run writes 0 rows, intraday then official close, bonus replaces the series, NSE→BSE→none, retries, cron chunks, cleanup, gateway, a build tracking a pre-M20 statement's share and following up) and 2 new daily-returns cases (a share counts; a bonus-sized jump is flagged); web build, lint and 42 tests pass. Not yet checked: a live staging run. On the first deploy, each household's next build (the stale read after the SNAPSHOT_VERSION bump) tracks its shares and asks for their history, and the follow-up build prices them. Later: corporate actions after the newest statement (M21), stocks in XIRR (M21), Upstox rate limits in the M16 load test |
| M28 | Benchmark score for funds and stocks | 8 | done (on staging since PR #22; niftyindices.com consent received, owner 2026-12-01, so it may run in production) | 2026-11-27 | `6508843` (draft), `454f454` | Built to plan §21.4 after the owner's answers (niftyindices.com TRI, owner getting consent; stocks vs Nifty 50 + sector line; 10-year stock history; index/hybrid/debt unscored). **Method from research** (owner asked): Morningstar's MRAR(γ=2) excess over 3/5/10 years with its 100 / 60:40 / 50:30:20 weights, plus freefincal's rolling 3/5-year consistency; 3-year minimum like Morningstar and Value Research; identical to the index = 50. **Calibration on public data** (257 direct-growth equity schemes, 203 scored): 87 ahead / 70 close / 46 behind, median 64. ✅ VERIFY: the M9 parse keeps categories (two AMFI vocabularies, both mapped); niftyindices answers 16 years per call for all 23 indices but **stalls user agents containing "fetch" or starting "Mozilla"** (`market-data/1.0` used); stock sectors from M11/M18 disclosures. Tests: worker 424 pass + 1 skipped (18 new in `test/score.test.ts`: MRAR, 50 for identical, 90/10 golden, caps, weights by months, young/gaps, month-ends, every category header of today's NAVAll, the saved niftyindices answer, ingest re-run writes 0, plan/score/upsert, IDCW → growth option, share with sector line, the build carrying scores and rebuilding on a change; M20's first fetch now 10 years); engine 92 pass + 6 private skipped (golden gains `score: null`); web build, lint and 48 tests pass. Screens checked headless at 360 px and 1440 px, dark and light: 0 page errors, no overflow. Not yet checked: a live staging run. Later: see plan §21.4 |
| M21 | Stock gains: buy prices and corporate actions | 8 | done (on staging since PR #22; NSE's OK received, owner 2026-12-01, so it may run in production) | 2026-11-27 | `ad75fdf` (draft), `cbf9fa9` | Built to plan §21.6 after the owner's answers (both tradebook import and manual average price; dividends as income only, not in XIRR; tax P&L import later; 7 brokers now: Zerodha, Groww, Angel One, Upstox, ICICI Direct, Paytm Money, Dhan). ✅ VERIFY: NSE's corporate-action API answers `market-data/1.0` (a "Mozilla" agent stalls, as niftyindices does), 2010–today in one call per year, 96% of rows with an ISIN; `EQUITY_L.csv` answers too. **Engine:** `parsers/tradebook.py` (header-driven, 7 profiles, Groww's encrypted Excel opens with the member's PAN via `msoffcrypto-tool`), `equity.py` (FIFO with splits and bonuses as they happen, bonus = nil-cost lot from the ex-date, intraday left out, CDSL units reconcile (partial / sold elsewhere), trades after the statement, manual price in today's terms, grandfathering from the 31 Jan 2018 high, dividends, merger/demerger banner, fund-NAV-stopped banner, units over time in today's terms). Stock gains share the ₹1.25 lakh exemption with funds. **Worker:** `market/corp.ts` (07:00 IST, last 30 days + one-time backfill from 2010, weekly symbols), migrations `market/0010`, `app/0013`; `POST/GET/DELETE /api/tradebooks`, `PUT/DELETE /api/stocks/cost`; tradebooks are direct path only (503 `engine_busy` + SPA retry, never parked); member delete and export cover them; `SNAPSHOT_VERSION` 7. **Web:** Add statement → Broker tab; holding dialog → Buy price, Dividends, banner. Tests: engine 124 pass + 7 skipped (18 parser tests on synthetic files per broker incl. encrypted Groww; 14 golden equity tests: FIFO with split and bonus, split after the statement, merger banner, partial/sold-elsewhere, intraday, old ISIN by symbol, grandfathering, shared exemption); worker 438 pass + 1 skipped (6 NSE parser/job on saved NSE rows, 8 tradebook/cost API); web 45 pass, build ok, headless 360/1280 px 0 page errors. **Private tradebooks: none provided**, so the counts-only check skips. Kotak, HDFC Securities, SBI Securities and Motilal Oswal wait for one real export header each |
| M23 | Competitor and market research | 9 | done (waiting for the owner to read the recommendations, `docs/research/COMPETITORS.md` §8) | 2026-11-27 | `31e90c4` | `docs/research/COMPETITORS.md` plus 4 sourced appendices in `docs/research/competitors/`: 17 products (INDmoney, Kuvera, ET Money, Groww, Zerodha, Value Research, MProfit, Wealthy, Tickertape, Portfolio360, Velthian, MF Central, PowerUp, NaviPlan, MFPA, Dezerv), 11 FIRE calculators, keyword clusters, 8 blog titles, subreddits and forums with their promotion rules. **Finding:** every big app needs an account (or OTP/KYC) per family member, and no one documents eCAS + CAS de-duplication across members; Portfolio360 is the closest twin but charges for the household view. Feature matrix, positioning line, landing sections + 3 headlines + 11 FAQ (M25), dashboard input (M24), FIRE inputs/outputs/method (M27). **Limits:** Reddit, etmoney.com and valueresearchonline.com refused the research tools (complaints from app stores, Trustpilot, forums and Reddit mirrors instead); no search volumes (autocomplete only). A manual Reddit pass is needed before M30 |
| M24 | Premium design refresh, logo and dashboard redesign | 9 | done (owner OK'd it on staging, 2026-12-01) | 2026-11-28 | `475ca47`, `8e59ef7`, `5920cd3`, `3f312f3` | Owner approved the look on 2026-11-27: the "Glass tile" wordmark, the owner's stacked app icon, dashboard direction A in its second version (Family with Everyone first, asset-class cards first, no statement dates, slow motion). The canvas was deleted at the owner's request; a local backup is in git-ignored `temp/design/`. **Built:** v2 tokens in `web/src/index.css` (gold `--primary` text-safe, `--gold` fill, glass, `cat-fd/ppf/epf/silver`, champagne `cat-gold`), `.glass`/`.glass-hero`/`.lift`/`.btn-gold`, gold default `Button`, sentence-case labels; `Wordmark` in both headers; `scripts/brand.mjs` (`npm run icons`) writes outlined wordmark SVGs, the app icon, favicon svg/ico, the PWA, maskable and Apple icons and the 120 px Google consent logo (replaces pwa-assets-generator); the new dashboard layout (`components/family.tsx`); theme colours `#0B0D12`/`#F5F3EE`; store screenshots regenerated (0 page errors). Plan §13 rewritten as the v2 reference and the `CLAUDE.md` rule updated. **Checks:** headless on demo data, 11 pages (4 dashboard tabs, members, settings, privacy, terms, security, login, link) at 360 and 1280 px, dark and light: 0 page errors, 0 overflow, 0 touch targets under 44 px on the phone (pre-existing small targets fixed: theme toggle, member switch, view-all links, Add buttons, XIRR info, transaction filters, Show details); consent screen 0 errors (its checkbox's 44 px target is its label); Add-statement dialog both sizes 0 errors. Contrast: every text pair AA in both themes (lowest 5.07:1). Web build and lint (only the 3 existing warnings) pass, 45 web tests pass. Later: email templates still use the old colours (`worker/src/lib/email.ts`); the login pitch copy waits for M25; `@vite-pwa/assets-generator` is now unused in devDependencies; a fund dialog wasn't opened in the headless run. **Owner follow-ups (2026-11-28):** unslop pass on every tab (adaptive overview with no empty slots, allocation donut back, Insights reordered with stock search), "Add asset" replaces "Add statement" (one list, OTP and Request hidden), returns per Assets section, short amounts with tap-for-full on phones, the app icon as favicon and every icon size rendered exactly. Headless on demo data, 7 household states, 360/1280 px, dark/light: 0 errors, overflow, small targets or half-empty cards |
| M34 | Broker files as a source: holdings statements, in any order | 8 | done (on staging since PR #22; no real broker file was available for a check) | 2026-11-28 | `365d934` | Built to plan §21.13; "As built" there. Owner had no other broker's header, so researched: **Groww** (owner's layout), **Zerodha Console** (high confidence) and **Dhan** (quantities only, no buy price); Upstox, Angel One, ICICI, HDFC Sky, Kotak, 5paisa not found (Later, one real header each). One upload: a non-PDF on `POST /api/statements` is a broker file (holdings or tradebook by the header row). Whose: file PAN → same account → matching name → else 422 `needs_member` and the SPA asks. Members without a PAN (`no_pan`, migration `app/0014`), "Is this the same person?" merge/keep-separate. Broker averages: invested and returns, no XIRR ("needs buy dates"), no tax lots. A tradebook alone shows what it still holds. `SNAPSHOT_VERSION` 8. **Tests:** engine 138 pass (14 new: Groww plain + encrypted, Zerodha sheets, Dhan, kind detection, golden: broker only, CDSL + broker, two accounts, newer file same account, tradebook + holdings, share only in newer file, tradebook alone); worker 446 pass (8 new: whose/needs_member, account/PAN/name matching, newer/older file, same file twice, locked file, sealed storage, build without statements, delete, export, merge, keep separate); web 46 pass, build and lint (no new warnings). Headless on demo data, 360/1280 px, dark/light (Stocks, ETFs, Members, Whose step): 0 page errors, 0 overflow, no small targets in the new pieces. Fixed on the way: the web counted a broker-file ETF as a mutual fund. Real-file check: no broker file in `data/` or `engine/tests/private/` (0 files) |
| M25a | Public site foundation and landing design | 9 | done (landing design approved 2026-11-29, `docs/design/M25_LANDING_SPEC.md`; the SEO tool decision moved to M25b, owner) | 2026-11-29 | `0425420` | **Design approved (2026-11-29)** after three rounds: headline "Your whole family's wealth, in one place."; one CTA "Get started free" + "See a demo family"; a security strip after the hero (green shield and lock; "built for the DPDP Act", not "compliant"; no RBI claim); CSS scroll reveal; a separate phone layout with few boxes. Canvas deleted at the owner's request, backup in `temp/design/m25a-landing/`. **Owner's answers (2026-11-29):** "wealth" not "investments", copy that doesn't read as machine-written; headline A; FAQ 6 "free now, some features may become paid later"; allow GPTBot and Google-Extended (plan §21.2). **Built:** `web/src/lib/seo.ts` (`PUBLIC_PAGES`, `PUBLIC_NAV`), SSR build + `scripts/prerender.mjs` (privacy, terms, security as real HTML, hydrated), per-page title/description/canonical/OG/Twitter, Organization + WebSite JSON-LD, `sitemap.xml`, `robots.txt`; only `SITE_ENV=production` is indexable (staging: noindex, `Disallow: /`, `X-Robots-Tag`); app shell always noindex; public header with FIRE/Blog links (off until built) and Sign in / Your portfolio; Worker "/" by session cookie (`worker/src/lib/home.ts`, no D1 query), `/landing` → `/`. SEO tools reviewed, nothing installed: claude-seo only as a 3-skill prompt subset, geo-audit-skill as its CLI from the reviewed commit. Landing canvas (private): desktop + 390 px boards, demo data, headline options as a tweak, live FIRE teaser; backup in `temp/design/m25a-landing/`. **Tests:** web 59 pass (13 new: seo, prerendered output), build + lint (7 existing warnings, none new); worker 458 pass, 1 skipped (12 new: home routing), typecheck + lint clean. Headless on the built pages, 360/1280 px, dark/light: 0 page errors, 0 hydration warnings, 0 overflow, h1 present with JS off, title follows client navigation; /, /login, /members, 404 unchanged. **Later:** the maker's note is the owner's to write; FAQ answers 2 and 11 to recheck against official sources (M26 does the CAS password rules); the footer's "Terms" link is 44 px tall but under 44 px wide (pre-existing) |
| M27 | FIRE calculator | 9 | done (owner checked it, 2026-12-01; reaches staging with the M25a + M27 merge) | 2026-11-29 | `a5e6e38` (plan), `28138b4` | Built to plan §21.3 after the owner's answers (year-by-year FIRE number with a simple-rule switch; healthcare 8%, education 10%, gold 10%; Monte Carlo stress tab with random returns; goals and share link in, tax/other income/coast/barista in Later). EPF tax rules verified (plan §21.3). Signed-in view is a fifth dashboard tab (`/#fire`), prefilled from the snapshot and manual assets; saved plan sealed (`fire_plan`, migration 0015), in export and deletion. Tests: web 99 pass (38 FIRE golden incl. a hand-calculated household), worker 463 pass + 1 skipped (5 new). Headless: `/fire` sends no request with the inputs (no /api, no third party), share link round-trips, 360 px and 1280 px in dark and light have no overflow or page errors |
| M26 | Blog | 9 | done (the 5 posts published in M25b after its SEO pass, 2026-12-02; live once the branch reaches staging) | 2026-12-02 | `31fab76`, `4289e93`, `293286c` | **Owner (2026-12-01):** draft all 8 M23 posts; byline "the PocketFolio team" (the Article author is the Organization). **Built:** posts as Markdown in `web/content/blog/` (how-to in its README), compiled at build time by `web/blog-plugin.ts` (`marked`, dev dependency); drafts only in the `vite` dev server, never in a build (no page, chunk, sitemap entry, feed item or card; a link to a draft becomes plain text); `/blog` and `/blog/<slug>` prerendered via `PUBLIC_PAGES` with og:type article, `Article` + `BreadcrumbList` JSON-LD, sitemap lastmod; RSS at `/blog/feed.xml`; byline, date, reading time, not-advice note, CTA, related posts; Blog nav link and `/blog` appear only once a post is published; `LatestPosts` ready for M25b. **Drafts:** all 8 written from official sources, `draft: true`. CAS password rules rechecked (NSDL and CDSL: PAN in capitals; CAMS and KFintech: set on the form), which also settles landing FAQ 2. Points the owner must check per post are in `docs/research/BLOG_REVIEW.md`. **Tests:** web 136 pass (blog unit tests, plus a scan of every shipped file for each draft's slug, title and description), build + lint (7 existing warnings, none new). Verification build with 4 posts temporarily published: 145 pass, including Article data, feed and sitemap per post; headless at 360/1280 px, dark/light: 0 errors, 0 overflow; a draft URL shows "Post not found". **Images (owner, 2026-12-01):** a designed cover per post (v2 style, also the share image) and annotated screenshots where posts give steps: CAMS, KFintech, NSDL, CDSL and MITRA pages (example values, nothing submitted) and PocketFolio from demo data (real company names, generic fund names); WebP via `sharp`, draft images never shipped (tested); web 139 tests pass, and 148 in a verification build with 4 posts published. **Rework (owner, 2026-12-02):** the 8 general posts were replaced by 5 "start using PocketFolio" posts in the easiest language (family tracker with a dated facts-only comparison table; CAMS/KFintech; CDSL; Zerodha/Groww/Dhan holdings statement; parents and spouse), new covers, new app screenshots (Add asset, upload form, broker file form); the writing rules came from six reviewed writing skills (blader/humanizer recommended, not installed without the owner's OK); found and fixed: NSDL-issued statements aren't read yet (§20), so the blog CTA and the M25a landing copy no longer claim NSDL; tables scroll sideways on phones. Checks: web 139 pass, and 150 with all 5 published; headless 360/1280, dark/light, 0 errors. Per-post checks in `docs/research/BLOG_REVIEW.md`. **Later:** the app's broker download hints differ from the brokers' help pages (`HOLDINGS_WHERE`, see BLOG_REVIEW); re-capture the KFintech screenshot (outlines cross its labels; repeat automated visits were blocked here); per-page share images for the non-blog pages (M25b); landing FAQ 11 (minors' folios) still open; the PWA install screenshots show the same demo bug (daily change shown ×100), from `scripts/pwa-screens.mjs` |
| M25b | Landing page build and full SEO pass | 9 | done (owner OK'd it without the staging check, 2026-12-02; reaches staging with the next merge) | 2026-12-02 | `a2633fc` | **Owner's answers (2026-12-02):** install claude-seo's 3-skill subset and the `geo` CLI; leave the maker's note out; drop FAQ 11 (minors' folios). **Built:** the landing page on `/` (`web/src/pages/landing.tsx`, words and demo data in `lib/landing.ts`) from the approved boards, one DOM restyled for phones; demo family on the dashboard's member switch; FIRE teaser on M27's calculator; latest 3 published posts; CSS-only scroll reveal and shield. `/` is two documents: `landing.html` (`data-page="/"`) for signed-out visitors, the app otherwise; the service worker now sends `/` to the Worker (offline: the shell). A share image per public page (`scripts/share-images.mjs` → `public/og/`), `SoftwareApplication` + `FAQPage` on `/`, `Organization` description and contact, `llms.txt`, Claude's crawlers named in robots.txt. **Blog:** 5 posts' titles, descriptions and some H2s tuned to M23's terms, published (`draft: false`, 2026-12-02), covers redrawn. **Audit** (`docs/research/SEO.md`): geo CLI + `geo validate` on all 11 pages (valid, no high/critical), Lighthouse 13.6.0; fixed in-text link contrast on policy pages, the hero's LCP, the blog's first-cover loading, Organization fields, the blog description. **Scores** (plan §21.2): SEO, accessibility and best practices 100 on every public page; performance 100 on `/`, `/fire`, policies, 93–94 on the blog; landing mobile LCP 0.90 s, CLS 0, TBT ≤ 20 ms, JS 163 KB gz. **Tests:** web 164 pass (23 new), build + lint (7 existing warnings, none new); worker 463 pass, 1 skipped, typecheck + lint clean. Headless 360/1280, dark/light on `/`, `/fire`, `/blog`, 2 posts, `/privacy`, `/security`: 0 page errors, 0 hydration warnings, 0 overflow; `/login` and `/members` (→ `/login`) unchanged. **Owner to do:** check `/` on staging after the next merge; Search Console property for `pocketfolio.in` (DNS) before M17. **Later:** HSTS on the zone (M16); a phone-sized `srcset` for blog covers (blog LCP ~3 s on throttled mobile); the maker's note when written; `sameAs` once social profiles exist (M30); Lighthouse 13's new "agentic browsing" check wants an ARD manifest at `/.well-known/ard.json` (today that path returns the app shell). **Owner's review (2026-12-02):** the reveal is now timed instead of scroll-scrubbed (no lingering blur, opened FAQ rows never blurred), with a few light effects (chart draw, bars, icons, staggered cards); the FAQ opens one answer at a time; the shield fades in and plays its lock when it comes into view; "See a demo family" removed (one button, "Get started free"); comparison: PocketFolio first and highlighted, "Other apps", new PAN/OTP and demat rows, red crosses; a quiet hero background (faint dots, two slowly drifting gold glows; Lighthouse 100, CLS 0, all animations composited); the public menu (FIRE calculator, Blog) reads as a menu: 15 px, medium, a soft pill on hover and on the current page; the logo goes to `/` on every page, login and consent included (dashboard if signed in, landing page if not; an expired session on `/` shows the landing page); `npm run dev`/`vite preview` show the landing page on `/` when signed out; **second full audit (2026-12-02):** blog post bodies were outlined out of `<main>` by React's prerender (invisible to crawlers that don't run JS) → `progressiveChunkSize: Infinity`; `/fire` gets `WebApplication` data; policy pages get `<lastmod>`; wording fixes (gold bonds, "guide"); Lighthouse SEO/a11y/best practices 100 on all 11 pages, `geo` 75 → 78 (details in docs/research/SEO.md) |
| M16 | Hardening and load tests | 6 | done (on staging; ETA partly met and D1 polling headroom recorded for M17, owner) | 2026-12-03 | `153a7ee`, `075fd3d`, `11073ff`, `81663a6`, `ae934b1`, PRs #26–#33 | **Built:** API rate limits wired (`RL_IP` before every /api route, `RL_USER` in requireSession; `429 too_many_requests`); security headers: the build writes the CSP (inline scripts by hash; tested), HSTS, nosniff, frame/referrer/permissions policies into `dist/_headers` (one block per path), the Worker adds strict headers to /api; alerts as `{ alert }` log lines (DLQ via a new consumer, engine 5xx/start, D1 overloaded, parse jobs queued > 1 h, email quota/config, NAV fetch) posted to the owner's **Telegram** group (owner: instead of email) with a 15-min global mute held by EnginePool; `POST /api/hooks/cloudflare` (Cloudflare Notifications → Telegram); **incoming email** (owner): Email Routing catch-all → `email()` handler → inbox copy + Telegram text + attachments as files, 60/h spam guard, bounce only if both fail (confirmed on staging); Settings → Fair use (`GET /api/usage`); Coming soon labels (CDSL OTP, KFintech auto-send); dependency audit (wrangler 4.170, vitest plugin 1.10.2, `ws` 8.23.1: worker 0 findings; web: 8 in build tools only); docs/OPERATIONS.md. **Load tests on staging** (synthetic users, a synthetic CDSL eCAS the real engine parses, `worker/scripts/load-test.ts`; numbers in plan §3.5): 2,000 uploads in 2 min all done direct (p95 3.7 s, 0 5xx, tmp/ empty, $0.09); 3,000 in 1 min: 239 through the queue, all done ($0.11); nightly 5,000 households over 30 min: all rebuilt, keeps pace ($0.08); polling as the SPA polls: 0 × 429. **Fixed from the results:** engine connect retries 1–5 s (uvicorn's 200-request restart on `basic`, ~1 build in 300 failed once); `pf-parse` batches of 10 in parallel (Queues kept it at concurrency 1; queued drain 4 → 6.6/s); ETA from the measured drain, shown only once measured (owner); alert mute off D1 (it flooded Telegram during D1 overload); a timestamp-flaky privacy test. Pool caps stay 60 + 60, max_concurrency 60. **Recorded for M17 (owner):** D1 refuses status polls at ~400/s from Europe (0.13 ms a query; the limit is queries in flight over ~200 ms): re-measure from India, D1 read replicas if needed; ETA 51% within ±50%, errs long: tune. **E2E on staging** (`worker/scripts/e2e-staging.ts`, real browser): magic-link sign-up → consent → password prompt → upload → dashboard → export → delete account, and `/` + `/settings` at 360/1280 px in light and dark: all 19 checks ok, 0 page errors, 0 CSP violations. It found two more, fixed: the service worker had precached the **landing page** as the app shell (`/index.html` → `/` before sign-in; React #418 on every app page), now the Worker always answers `/index.html` with the shell; and the CSP blocked Cloudflare's injected Web Analytics and Bot Fight Mode scripts (owner: keep both): analytics domains allowed, and every page now passes through the Worker for a per-response CSP nonce that Cloudflare copies onto its script. Cleanup: 10,541 synthetic accounts deleted (parallel, time-boxed purge), 0 left, `tmp/` empty. **Tests:** worker 490 pass + 1 skipped, web 170 pass, typecheck + lint clean. **Owner to do:** add the Cloudflare webhook destination + usage alerts (token can't; docs/OPERATIONS.md); keep the bot token pasted in chat revoked; the privacy notice should name Web Analytics and Telegram (M17 legal review) |
| M31 | Cost per user and pricing study | 6 | done (owner: no AI review for now, D7 stays; the domain renewal price is still a placeholder) | 2026-12-03 | `3db24fd` | `docs/research/COST_AND_PRICING.md` + `cost-model.py`. **Cost per active family per year, before AI: ₹9 (1k families, $8/month), ₹3 (10k, $27/month), ₹1.80 (100k, $159/month)**, from staging usage (GraphQL analytics: quiet days for the fixed load, the M16 load-test windows for the cost of each poll, rebuild and upload) × prices read on 2026-12-03 (sources in §2 of the study). The billing API is 403 to the token, so the bill is rebuilt from usage. Plan §18 replaced. **AI:** 7 Workers AI models on 2 synthetic families with planted issues (`worker/scripts/ai-eval/`, answers in `docs/research/ai-eval-answers/`). DeepSeek V4.1 Flash found every issue at ~$0.004 a review and GLM-5.3 was best at ~$0.03. GPT-OSS-120B, Llama 4 Scout and Mistral Small 3.1 made tax or 10× amount errors, and Qwen3.8 timed out. Claude was estimated from prices only (no key, owner). **Owner chose no AI review for now** (D26, §21.8); M32 is on hold. Pricing: D7 unchanged; the recommendation to look again at 10k active families or 6 months after launch isn't confirmed. Later: sample Workers Logs for successful calls and skip identical `snapshot.bin` writes (both matter only near 100k); re-run the model on production figures after the first month (M17) |
| M17 | Production launch | 6 | in progress (live on pocketfolio.in since 2026-12-02 23:00 UTC; needs owner: the browser smoke test, Google brand verification, go-live OK) | 2026-12-03 | | **Owner (2026-12-03):** Google production client created, Email Service quota request filed (5,000/day), GitHub `production` environment gated (owner as reviewer, `main` only); launch without real broker-file checks; privacy wording (Web Analytics, Bot Fight Mode, Telegram) and marketing come later. **Created:** D1 `pocketfolio-app` + `pocketfolio-market` (apac), R2 `pocketfolio-data` + `tmp/` 1-day rule, 5 queues, Turnstile widget; 12 secrets on Worker `pocketfolio` (new KEK, pepper, auth, engine and webhook secrets generated into `.dev.vars` as `PROD_*`, never printed; no `EMAIL_SINK_KEY`). `wrangler deploy --env production --dry-run` binds all of them. BharatStock split 50 production / 10 staging (one key, 60 a day). Production build: robots allows crawling, sitemap 11 URLs on pocketfolio.in, only the app shell noindex. Workflow health check: a Bot Fight Mode 403 is a warning, not a failure; no workers.dev URL for production. **Finding:** from India the zone is served from Marseille, the path M16 measured, so ~400 polls/s stands; the ETA tune and D1 read replicas move to before marketing (owner). Docs: OPERATIONS.md "Production". **Deployed** (PRs #34–#37): health ok, crons registered, alerts webhook and support email reach Telegram. **Bug found in production:** every dashboard build timed out: `interceptOutboundHttp` registered after `start()` waited on provisioning and hung, and one EngineBatch slot then stayed "running" but dead while fill-first kept picking it. Fixed: route before start, probe + replace unresponsive containers, per-step deadlines, 10-minute cooldown for a failed slot; builds now 3–10 s. **Market data seeded from staging** (owner): 12 public tables + 40 R2 files, production rows kept (OPERATIONS.md). |
| M30 | Social marketing playbook (Reddit, LinkedIn, X) | 9 | todo | | | |
| M32 | AI portfolio analysis | 10 | blocked (needs owner: dropped for now, 2026-12-03; restart with a model choice from M31 §5.6) | | | |
| M33 | Admin panel | 10 | todo | | | |

Status values: `todo` · `in progress` · `blocked (needs owner: …)` · `done`.

---

## How Claude runs a milestone

1. **Read first:** `CLAUDE.md`, the plan's §0 rules, this section, then only the milestone's "Read" list. Don't read
   the whole plan every time.
2. **Pick the milestone:** the one the owner named, otherwise the first row in the Status table that isn't `done`.
   Never skip ahead. If the previous milestone isn't `done`, finish or unblock it first.
3. **Check "Needs from owner"**, and any **"From M23"** line (open decisions from the research): ask the owner
   those questions before building. If anything is missing, stop before writing code. Set the row to
   `blocked (needs owner: …)` and tell the owner exactly what's needed and how to provide it. **Secrets go in a
   git-ignored file (`worker/.dev.vars`, `.env`), never in chat.** Claude reads them from there and never prints them.
4. **Branch:** all milestones are built on the single branch **`multi-user`**, one or more commits per milestone, with
   the commit subject starting `M<N>:`. The owner opens a PR to `main` after a set of milestones. Never commit
   milestone work to `main` directly.
5. **Build only what the milestone lists.** Anything useful but out of scope goes in the row's Notes, or in a "Later"
   bullet under the milestone, not in code.
6. **⚠️ VERIFY items in scope:** check each against current docs or by running it. Then edit the plan: replace
   ⚠️ VERIFY with ✅ and the finding, or with the fallback used and why (plan rule §0.6).
7. **Tests:** run every command under "Done when". All must pass. Paste the summary lines (counts, pass/fail) into
   the final report. **Never paste statement data, PANs, names, amounts or passwords** (plan §0.1). Real-PDF checks
   print counts and ok/fail only.
8. **Finish:**
   - commit on `multi-user`;
   - update the Status row (status, date, branch, short notes);
   - don't push or open a PR unless the owner asks. They open PRs after a set of milestones.
9. **Stop.** Report what was built, the test results, what was verified, and what the owner must do before the next
   milestone. **Don't start the next milestone in the same session.** The owner should start a fresh session
   (`/clear`) for each milestone.

**Standard commands** (they exist from the milestone that creates them):
- Engine: `cd engine && uv run pytest -q`
- Worker: `cd worker && npm test` (vitest with `@cloudflare/vitest-plugin`, the renamed `vitest-pool-workers`; needs Docker and Node ≥ 22.12), `npm run typecheck`, `npm run lint`
- Web: `cd web && npm run build && npm run lint`
- Local stack: `cd worker && npx wrangler dev`, with Docker running for the containers

---

## M0: Repo setup
**Goal:** a clean base to build on.
**Read:** plan §0, §5.
**Needs from owner:** confirmation of the branch base. Default: merge `ui-bento-redesign` into `main` (the plan is
written against the bento design, commit `089634a`).
**Build:**
- Merge `ui-bento-redesign` into `main` and resolve conflicts with the PocketFolio rename (`dd308df`). Check that
  `web` builds.
- Create the target folders (`/engine`, `/worker`) with placeholder READMEs.
- `.gitignore`: `engine/tests/private/`, `worker/.dev.vars`, `worker/.wrangler/`, `*.local.*`.
- `worker/.dev.vars.example` listing every secret name from plan §15.2, with no values.
- GitHub Actions `ci.yml`: on PR, run web build and lint. (Engine and Worker jobs are added in the milestones that
  create them.)
- Keep the current local app (`app/`, `uvicorn app.main:app`) working. It's the reference for the M10 parity check.

**Done when:** `cd web && npm run build` passes, CI runs on a test PR or locally with `act`, and the old local app
still starts.

## M1: Python engine extracted and containerised
**Goal:** the parsers and analysis run as a stateless HTTP engine in Docker.
**Read:** plan §3.2, §3.3, §10.1 C5, §10.2 (refactor part), §14.
**Needs from owner:** Docker Desktop running. Optional: a large multi-year detailed CAMS statement in
`engine/tests/private/` (plan §19).
**Build:**
- Copy `app/parsers`, `analysis.py`, `portfolio.py`, `market.py` and the matching parts of `stocks.py` into
  `engine/engine/`. **Leave `app/` in place** until M10.
- BytesIO support (`parse_cdsl_cas` `source=` fix). Remove all file writes.
- `/parse` takes one verified password and the detected `kind` (§14), and returns
  `{ok, kind, pan, statement}` or `{ok:false, code}`.
- Refactor `build_portfolio` into a pure function over `StatementInput[]` and `MarketData` (§10.2). Member IDs come
  from input, not `m0/m1`. NAVs come from the payload for now (R2 comes in M10).
- `server.py` (FastAPI): `/parse`, `/build`, `/health`, the `X-Engine-Key` check, the one-job semaphore with
  `asyncio.to_thread`, a fast 503 when busy, access logs off.
- Dockerfile: slim, non-root, read-only filesystem, process recycling (§14).
- `engine/cli.py`, replacing `parse.py`, as a dev tool.
- Tests: synthetic fixtures (`ABCDE1234F`, fake funds), a golden snapshot, FIFO/LTCG/merge tests, private-PDF tests
  (counts only, skipped when the folder is absent).
- **Measure** parse CPU and peak RSS for each private PDF, and build CPU for the largest household. Write the numbers
  into plan §3.3.

**Done when:**
- `uv run pytest -q` passes.
- `docker build` works, and `docker run` + `curl /health` works.
- A private PDF parses through `/parse` and `/tmp` in the container is empty afterwards.
- A second concurrent `/parse` gets 503.

## M2: Worker scaffold and engine pool (local)
**Goal:** the TypeScript Worker serves the SPA and reaches the engine through `EnginePool`, all locally.
**Read:** plan §4, §5, §14 (EnginePool, container classes), §15.1.
**Needs from owner:** Docker running. No Cloudflare account is needed yet; everything runs under `wrangler dev`.
**Build:**
- `/worker`: Hono app, `wrangler.jsonc` with every binding from §15.1 (both D1s, R2, 4 queues + DLQ, rate limits, 3 DOs,
  2 container classes), empty migration folders `migrations/app` and `migrations/market`. Static assets serve
  `web/dist` with SPA fallback.
- `EngineFast` / `EngineBatch` (Container DOs, 60 s inactivity) and `EnginePool` (leases, fill-first, expiry,
  moving averages, `acquire`/`release`).
- `GET /api/health` → pool → `EngineFast-0` → `/health`.
- Vitest with the Workers pool. Unit tests for `EnginePool`: fill-first, lease expiry, 1 job per slot, busy + ETA.
- Vite proxy from `web` to :8787.
- ⚠️ VERIFY now: the container `scheduling_policy` keys, `@cloudflare/containers` usage, inactivity timeout API, and
  local container support in `wrangler dev`.

**Done when:** `npm test` and `npm run typecheck` pass, `wrangler dev` serves the dashboard shell, and `/api/health`
returns the engine version through the pool.

## M3: Spike: pdf.js pre-check inside a Worker
**Goal:** settle the riskiest unknown before building on it.
**Read:** plan §10.1 A4–A5, §3.3 (pre-check table), D19.
**Needs from owner:** none. Private PDFs are already in `data/`. The KFintech password goes in `worker/.dev.vars` as
`TEST_PDF_PASSWORD`, never in code or chat output.
**Build:**
- `worker/src/lib/pdfcheck.ts`: open with candidates, detect the type from pages 1–2, find the holder's PAN
  (labelled, 4th letter `P`), page count, and an outcome code. Loaded by dynamic import.
- Tests on synthetic PDFs (generate a small encrypted test PDF in the test setup) plus private PDFs (booleans only).
- Measure CPU and memory inside workerd for the private PDFs and for a generated 10 MB / 300-page PDF.
- If pdf.js won't run in workerd, try fallback 1 (`unpdf`), then fallback 2 (an engine `/precheck` endpoint). Record
  the outcome in plan §10.1 A5.

**Done when:** the pre-check agrees with the Python parser on every private PDF (type, password index, PAN found), the
measurements are in plan §3.3, and the chosen approach is marked ✅ in the plan.

## M4: Cloudflare staging and CI
**Goal:** the same stack running on `staging.<APP_DOMAIN>`, deployed by CI.
**Read:** plan §15 (all), §3.4 (limits).
**Needs from owner:**
- Cloudflare account on **Workers Paid**.
- `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, with the permissions listed in the setup answer: Workers, D1, R2,
  Queues, KV, Containers, Turnstile, Routes, DNS on the zone, and Account Settings read. Put them in `worker/.dev.vars`.
- `<APP_DOMAIN>` with DNS on Cloudflare.
- An OK to add the two Cloudflare values as GitHub Actions secrets with `gh`.

**Build:**
- Create staging resources:
  - D1 `pocketfolio-app-staging` and `pocketfolio-market-staging` with the `apac` hint;
  - R2 bucket with the `tmp/` 1-day lifecycle rule;
  - 4 queues + DLQ;
  - Turnstile widget (site key + secret).
- Generate `BETTER_AUTH_SECRET`, `DATA_KEK_V1`, `PAN_PEPPER` and `ENGINE_SHARED_SECRET` with `wrangler secret put`.
  **Tell the owner to store `DATA_KEK_V1` and `PAN_PEPPER` in their password manager.** Never print them.
- `wrangler.jsonc` environments: `staging` and `production` (production resources are created in M17).
- CI: on PR, engine pytest + worker test/typecheck/lint + web build. On merge to `main`, apply migrations to both D1s
  and deploy to staging. Production is a manual job.

**Done when:** `https://staging.<APP_DOMAIN>/api/health` reaches a container in Cloudflare, and the CI deploy works from
a merge.

## M5: Sign-in
**Goal:** users can sign in. Every request knows its household with no extra D1 reads.
**Read:** plan §7.1, §7.3, §13 item 1, §13A.5 (email code), D3–D5.
**Needs from owner:**
- Google OAuth Web client IDs and secrets for localhost:8787 and staging (consent screen in Testing mode, with your
  test emails added).
- `pocketfolio.in` onboarded in Cloudflare Email Sending (✅ owner, 2026-11-25). No API key is needed, because the
  Worker uses the `send_email` binding. If a deploy with the binding is refused, the Cloudflare token also needs
  Email Sending: Edit.
- Two email addresses you can read.

**Build:**
- Better Auth on D1 `DB`: Google, magic link + email OTP in one email, cookie cache, `householdId` /
  `consentVersion` session fields, narrowed rate-limit rules, migrations `app/0001_auth.sql` (+ `0002_household.sql`).
- Household + empty snapshot row created on signup. DEK generated and wrapped (`crypto.ts` key parts only).
- `EmailSender` + Cloudflare Email Service (`send_email` binding `EMAIL`), sending through `pf-email`, one call per
  message with per-message retry (plan §7.3). A staging-only email sink for automated tests.
- Turnstile check on the email form. Session middleware, `/api/me`, `/api/config`, sign-out, the global 401 handler.
- Frontend: `/login` (Google primary, email link/code, PocketFolio wordmark), the avatar menu, a tiny router.
- ⚠️ VERIFY: Better Auth option names (cookieCache, additionalFields, rateLimit customRules), the combined link + code
  email, the `send_email` binding config (sender restriction, local dev with `remote`), the Email Service error codes,
  and Email Routing (`support@`) coexisting with Email Sending on the zone.

**Done when:**
- Sign-in with Google and with a magic link works on staging, and the 6-digit code works.
- The auth tests in plan §16 pass.
- A warm-cache request makes 0 D1 session queries (counted in a test).

## M6: Tenant data, encryption, members
**Goal:** the secure data layer every later feature uses.
**Read:** plan §6, §8, §9.1, §9.2 (members rows), D18.
**Needs from owner:** none.
**Build:**
- Migration `app/0003_app.sql` (household and snapshot already exist from M5's `0002_household.sql`): member, statement, parse_job, pending_statement_password, quota,
  audit_event, consent (gating comes in M14).
- `crypto.ts` (seal/open, AAD, KEK versions) and `blob.ts` (gzip, then encrypt, with a flags byte).
- `tenant.ts` guard. `/api/members` list, rename and delete (delete cascades blobs and enqueues a rebuild once that
  queue exists).
- `quota.ts` helpers (atomic increment-with-limit).
- Frontend: Members page shell (empty state), Settings shell.

**Done when:** the isolation and crypto tests in plan §16 pass, and two test accounts can't see each other's members
by ID guessing (404).

## M7: Upload, direct path
**Goal:** a user uploads a statement and it's verified, parsed and stored encrypted, with no PDF ever stored.
**Read:** plan §10.1 A–C, D19, §11 (upload limits), §13 item 5.
**Needs from owner:** none.
**Build:**
- `POST /api/statements` with the file and an optional password only: checks A1–A5 (the M3 pre-check), candidate
  passwords (typed, each member's PAN, pending KFintech passwords), D19 member resolution, pool lease, engine
  `/parse`, `storeStatement` (one `DB.batch()`).
- Market migration `market/0001_market.sql` (`tracked_scheme`, `fund_portfolio`, `scrape_run`). Multi-row
  `tracked_scheme` upsert.
- `DELETE /api/statements/:id`. Keep 24 statements per member.
- Frontend: the new add-statement dialog (file + collapsed password field, instant errors, "Added to <member>").
  The rebuild isn't wired yet; show "Statement added".

**Done when:**
- The Upload, Pre-check and No-PAN tests in plan §16 pass.
- A private PDF uploaded on staging gives one encrypted statement blob in R2 and nothing in `tmp/`.
- A raw read of the blob shows no plaintext.

## M8: Upload, queued path
**Goal:** bursts never time out. Parked PDFs are encrypted and always deleted.
**Read:** plan §10.1 D, §6 (parse_job), §9.2 (jobs), §10.3 (`tmp-sweep`), §11 (job caps).
**Needs from owner:** none.
**Build:**
- Pool `busy` → park in `tmp/` (encrypted, no gzip), `parse_job`, `pf-parse` consumer with slot waits that don't count
  as attempts, retries, and delete-on-every-outcome.
- `GET /api/jobs`, `GET /api/jobs/:id` (with `Retry-After`), `DELETE /api/jobs/:id`.
- `tmp-sweep` cron, lost-message re-enqueue, the parked-PDF global cap, ETA from the pool.
- Frontend: the queued state with ETA and the "you can close this window" note, the Processing list, failed-job toast.

**Done when:**
- Carried over from M7 (owner, 2026-11-26): after the owner merges M6–M8 and CI deploys staging,
  `node scripts/upload-smoke.ts https://staging.pocketfolio.in` passes (one sealed blob, nothing in `tmp/`, no
  plaintext in a raw read).
- The Queued-upload and EnginePool tests in plan §16 pass with the pool forced to 0 slots.
- After a run, `tmp/` is empty.
- A job older than 24 h is swept.

## M9: NAV store (market data)
**Goal:** our own daily NAV database, filled from AMFI.
**Read:** plan §10.4 (all), §10.3 (jobs table), D15, D17.
**Needs from owner:** none.
**Build:**
- Migration `market/0002_nav.sql` (INTEGER codes and dates).
- `amfi.ts` parser with unit tests on saved public AMFI files.
- `nav-ingest` ×4 crons (batched inserts, upsert that skips unchanged rows, `market_day`, finality).
- `nav-backfill` on `pf-market` (mfapi, then the AMFI history fallback), `nav-repair`, R2 series for tracked schemes,
  `/api/market/status`.
- Read replication on the market DB, and reads through `withSession`.

**Done when:**
- The NAV-ingest tests in plan §16 pass.
- After one night on staging, every tracked scheme has the latest business-day NAV.
- Re-runs insert 0 rows.

## M10: Snapshots and the live dashboard
**Goal:** the dashboard shows the user's real portfolio, matching today's local app.
**Read:** plan §10.2, §10.3 (prebuild), §13 items 4 and 8, §14 (EngineBatch).
**Needs from owner:**
- An R2 read-only S3 token for `market/*` (`R2_MARKET_READONLY_ACCESS_KEY_ID` / `_SECRET`), unless the Cloudflare
  token can create it.

**Build:**
- Engine `/build` reads NAV series from R2 (LRU cache).
- `pf-rebuild` consumer: debounce, single-flight claim, versioned snapshot keys, compare-and-set pointer, cleanup.
- Streamed `GET /api/portfolio` and `/api/portfolio/status`. Stale reads trigger a lazy rebuild. `snapshot-prebuild`
  after a final market day.
- Frontend: onboarding empty state, dashboard wired to real data, stale/building banner, sandbox notice removed,
  progress after upload.
- **Parity check:** for the same private statements, the snapshot equals the old local app's `/api/portfolio`, member
  IDs aside. Then delete `app/`, `parse.py` and `static/`, and rewrite the README "Run" section.

**Done when:**
- Carried over from M9 (2026-11-26): after the owner merges and CI deploys staging (which applies `market/0002_nav.sql`),
  and one night of nav-ingest runs, `node scripts/nav-check.ts` passes (every tracked scheme has the latest
  business-day NAV, later runs insert only new rows, every tracked scheme is backfilled).
- The Jobs tests in plan §16 pass (including "4 uploads → 1 build" and the older-build race), and the parity diff is
  empty.

## M11: Stocks inside funds (BharatStock fallback job)
**Goal:** the stocks view works for everyone, without threads.
**Read:** plan §10.3.1 (fallback part only), D10.
**Needs from owner:** `BHARATSTOCK_API_KEY` in `.dev.vars`, and confirmation that it may be used from the cloud
(50 calls a day).
**Build:** the BharatStock job on `pf-market` with the global daily budget in `quota`, `fund_portfolio` rows and R2
blobs, and the snapshot `stocks` section built from them.
**Done when:** equity funds in a test household get holdings, and the budget stops at the limit.

## M12: Daily returns
**Goal:** "Today: +₹… (+…%)" and daily history.
**Read:** plan §10.5 (all).
**Needs from owner:** none (needs M9 data).
**Build:** the engine adds `amfi_code`, `units_timeline` and `units_exact` to snapshots. Then the `dailySeries()` pure
function, the endpoint with its cache, the Today tile, the 1D column, and the Daily returns panel.
**Done when:** the daily-returns golden tests pass, the day change matches a hand calculation for a test household,
and a cached call takes < 50 ms.
**Owner additions (2026-11-26):** the dashboard shows returns from the last statement up to today. Active SIPs are
estimated after the statement date and valued at the latest NAV, and a newer upload replaces the estimates. SIP run
days and statuses follow brokers and RTAs: a weekend or holiday runs the next business day, and an instalment is "In
progress" until units show (T+2), then "Done". See plan §10.5.1.

## M14: Privacy and compliance
**Read:** plan §12, §8 (deletion), §9.2 (export, delete), §13 items 3 and 7.
**Needs from owner:** legal entity name, grievance officer name and email, and jurisdiction. If they're missing, build
with clearly marked placeholders and set the row to `done (placeholders)`.
**Build:**
- Consent screen and gating (403 `consent_required`).
- `/privacy`, `/terms`, `/security`, including the PDF-handling text and "Not investment advice".
- Export, delete account (crypto-shred, `h/` and `tmp/` prefixes), inactivity job, `audit_event` writes.
- `docs/INCIDENT_RESPONSE.md` and the README privacy rewrite.

**Done when:** a deleted account leaves no rows, no R2 objects and no DEK, and the export contains all of the user's
data and nothing else.

## M15: Installable app (PWA)
**Read:** plan §13A (all), D14.
**Needs from owner:** none (demo-data screenshots are generated, never real portfolios).
**Build:** everything in §13A.1–§13A.6.
**Done when:** everything in §13A.7 is true.

## M22: Reject disposable email addresses
**Goal:** new accounts can't be made with throwaway inboxes (mailinator etc.).
**Read:** plan §21.7, §7.1, §7.3.
**Needs from owner:** none.
**Build:**
- Bundle the open-source `disposable-email-domains` list at build time (✅ M22: npm `disposable-email-domains-js`, CC0,
  ~200 KB, released several times a month; see plan §21.7). Subdomains of a listed domain count as listed. It's refreshed when dependencies are updated.
- `POST /api/login/email` checks the domain before Turnstile's token is spent and before any email is queued:
  `400 disposable_email`, with friendly copy on `/login`. **Only new accounts are blocked:** an address that already
  has a user still signs in. Google sign-in isn't checked.
- Log only the outcome code, never the address or the domain.

**Done when:** tests cover a listed domain, a listed subdomain, mixed case, an existing user on a listed domain (still
signs in), an unlisted domain, and no email queued on refusal. `/login` is checked headless at 360 px and desktop.

## M23: Competitor and market research
**Goal:** know who else serves Indian families, what they offer, and what PocketFolio does better, before the redesign
and the public pages.
**Read:** plan §21.1–§21.3, §21.10, `README.md`, the live staging app.
**Needs from owner:** none. No code, no user data. Only public pages are read.
**Build:** `docs/research/COMPETITORS.md`, with sources and the date read:
- Competitors: at least INDmoney, Kuvera, ET Money, Groww, Zerodha Console/Coin, Value Research, MProfit, Wealthy,
  Tickertape, Portfolio360, Velthian, and any family-portfolio tracker the search finds. For each: features (family
  view, CAS import, stocks, gold, FD/PPF/EPF, FIRE, tax, AI), pricing, data/privacy stance, sign-in, landing page
  structure and design, and what users complain about (Reddit, app-store reviews).
- **Where PocketFolio adds value:** a feature matrix and a one-line positioning.
- **Landing page:** recommended sections, headline options, proof points, FAQ, calls to action.
- **Dashboard:** what the best dashboards show first, as input to M24.
- **FIRE calculators:** compare velthian.com/fire.php, portfolio360.co.in/fire and the best others, and recommend the
  inputs and outputs for M27.
- **Keywords:** search terms and questions families ask (for M25/M26), plus the subreddits and communities for M30.

**Done when:** the document exists, every claim has a source, and the owner has read the recommendations.

## M24: Premium design refresh, logo and dashboard redesign
**Goal:** PocketFolio looks premium, not "vibe coded": a gold-accented design system, a new logo, and a redesigned
dashboard, applied to every existing screen.
**Read:** plan §13, §21.1, `docs/research/COMPETITORS.md` (M23).
**Needs from owner:** OK on the design direction (a written spec with 2–3 rendered options of the dashboard and the logo,
in the first session), then OK on the final look.
**From M23 (ask the owner in the first session, with the design options):** read `docs/research/COMPETITORS.md` §5 (dashboard) and §3
(feature matrix). Ask: (1) add a per-member split under the family total? (2) add "last statement: <date>" per member
(Claude's idea, not seen elsewhere)? (3) asset-class cards for every type instead of a funds-first layout? The logo and
copy must not echo Portfolio360's "Your family's wealth, in one number" (§3).
**Build:**
- **Logo:** a two-part wordmark in SVG: "Pocket" in plain text, "folio" on a gold, glass-like rounded block. Light and
  dark versions, a square mark, the favicon, the PWA icons and maskable icons (replacing the M15 ones), and the Google
  consent-screen logo.
- **Design system v2:** gold accent palette with contrast checked (WCAG AA) in dark and light, type scale, surfaces
  (glass/elevation), components and motion, written into plan §13 as the new reference. Update the `CLAUDE.md` hard
  rule to point at it.
- **Dashboard redesign** from M23's findings, in the new system, with the same data and no feature changes. It covers
  every asset type built by then (mutual funds, stocks, ETFs, FD/PPF/EPF, gold and silver), not only mutual funds.
- Restyle every existing screen: login, consent, members, settings, legal pages, dialogs, toasts, install sheets,
  and the screens added by M13 (link device), M19 (FD/PPF/EPF), M29 (gold/silver), M20 (stocks and ETFs), M28
  (benchmark score) and M21 (stock gains, corporate actions).
- Regenerate the M15 store screenshots from demo data.

**Done when:** every screen is checked headless at 360 px and 1280 px, dark and light, with 0 page errors, no overflow
and 44 px touch targets. Contrast passes AA. `web` build and lint pass. The owner OKs the result on staging.

## M13: QR device login
**Read:** plan §7.4, D2, §13 items 1, 2 and 7.
**Needs from owner:** none.
**Order:** after M15 (owner, 2026-11-26), so the QR flow is built and tested in the installed app too (plan §13A.5).
**Owner decisions (2026-11-26):**
- **One account, many devices, like WhatsApp Web.** The linked device signs in to the approving device's own account:
  same user, same household, same data. It doesn't create a user, ask for an email, or sign up. It's just one more
  session for that user.
- **No "new device" email.** Instead, an in-app notice: the account's other devices show a one-time "New device
  linked: Chrome · macOS · Mumbai" toast, and Settings → Devices marks the device "New". The `audit_event` is still
  written.

**Build:** the device-authorization plugin, the `/login` QR tab, the `/link` approval page, the scanner, the cookie
bridge if needed, the Devices list, and the in-app "New device linked" notice.
**Done when:** the QR auth tests in plan §16 pass (including: the new session belongs to the approver's user and
household, no user row is created, and no email is queued), and phone-to-desktop linking works on staging.

## M34: Broker files as a source: holdings statements, in any order
**Order:** the very next milestone, started right after the M24 UI changes are committed (owner, 2026-11-28).
**Goal:** a broker's holdings statement (Groww first) or tradebook works on its own, even as someone's first upload,
and shows everything that can be worked out from it, never counting a share twice.
**Read:** plan §21.13 (D29), §21.6 (tradebooks, FIFO, manual average price), §10.1 (upload), D19.
**Needs from owner:** the header row (only) of the holdings export of any broker other than Groww that should be
supported; Groww's layout is known (§21.13).
**Build:**
- **Engine:** `parsers/broker_holdings.py`, header-driven like `parsers/tradebook.py`, Groww profile first. Rows: ISIN,
  name, quantity, average buy price. The preamble (name, client code) is read only to suggest the member's name and to
  key "same account" (client code kept as an HMAC, never in clear); the as-on date is kept.
- **One upload for shares:** the statement upload accepts PDF (statement), and CSV/XLSX (holdings statement or
  tradebook, told apart by the header row). Groww's encrypted Excel opens with a known PAN as tradebooks do.
- **Members without a PAN (D29):** a first broker file creates the member from the file's name after the user confirms
  it or picks an existing member. A later CDSL/CAMS statement with a matching name asks "Is this the same person?";
  yes merges, no keeps two.
- **Counting (D29):** CDSL quantities win when the person has a CDSL statement; broker files then add buy prices only,
  and shares only in a newer broker file get a "upload a newer CDSL statement" note. Without CDSL, broker holdings
  files add up across broker accounts; a newer file from the same account replaces the older one. Tradebook lots beat
  a holdings file's average for the shares they cover. The same file twice is refused.
- **Returns:** invested, value and returns from the average buy price; XIRR "—" ("needs buy dates") for shares with no
  dates, and they are left out of portfolio XIRR. Tax views skip them (no lots).
- Storage sealed like tradebooks; member delete and export cover it; `SNAPSHOT_VERSION` bump.

**Done when:** synthetic Groww files (plain and encrypted) parse; golden tests cover: broker file only (value, invested,
returns, XIRR "—"), CDSL + broker file (CDSL quantity, broker price, no double count), two broker accounts, a newer
file from the same account, tradebook + holdings file for one share, a share only in the newer broker file, the same
file twice, and the name-match merge. Screens checked headless at 360 px and desktop, dark and light, demo data only.

## M25a: Public site foundation and landing design
**Goal:** the public-page groundwork that `/fire` (M27) and the blog (M26) build on, and an approved landing design
that already includes the FIRE calculator and the blog.
**Order:** owner, 2026-11-29: M25 split in two. M25a → M27 → M26 → M25b, so the landing page and the SEO pass see
every public page.
**Read:** plan §21.2, §21.3, §13 (v2 from M24), `docs/design/M24_DESIGN_SPEC.md`, `docs/research/COMPETITORS.md`.
**Needs from owner:** answers to the four questions below. OK to install the SEO skill after Claude's review. OK on the
landing design and copy (canvas, below).
**From M23 (ask the owner before writing copy):** read `docs/research/COMPETITORS.md` §1 (positioning), §4 (landing) and
§7 (keywords, AI search), and `docs/research/competitors/keywords-communities.md` (suggested section order). Ask:
(1) is the positioning line OK? (2) headline A, B or C (§4)? (3) the answer to FAQ 6, "is it free, and how do you make
money?" (D7 says free with fair-use limits; pricing waits for M31), (4) robots.txt: allow `OAI-SearchBot` and
`PerplexityBot`; block or allow `GPTBot` and `Google-Extended` (training)? Never invent proof points (§4).
**Build:**
- **SEO tooling:** read the third-party code of github.com/AgricIDaniel/claude-seo (and what claudeseoskill.com
  describes) and https://github.com/seo-skills/geo-audit-skill in full. Check that they send nothing anywhere and run
  nothing unexpected. Write the review into `docs/research/SEO.md`. Install as a project skill only with the owner's
  OK. The audit itself runs in M25b, once every public page exists.
- **Prerendering:** public routes are built as real HTML at build time (not only the SPA shell). Prove it on
  `/privacy`, `/terms` and `/security`, in a way that M27 (`/fire`), M26 (`/blog/*`) and M25b (`/`) only add routes.
  A signed-in visitor on `/` goes straight to the dashboard (decide in the plan section how: cookie check in the Worker
  or a client redirect). Until M25b, signed-out `/` keeps today's behaviour.
- **Public layout:** a shared header (logo, FIRE calculator, Blog, Sign in) and footer (legal pages) in design system
  v2. A nav link only shows once its route exists.
- **Metadata helper** used by every public page: title, description, canonical, Open Graph and Twitter tags,
  `Organization` and `WebSite` structured data. `sitemap.xml` generated from the public route list, `robots.txt`
  (staging always `noindex`), `noindex` on app routes.
- **Landing design:** a design canvas (as in M24) with the M23 sections plus a FIRE section (what the public calculator
  does, and what signed-in users get: the year they can reach FI from their real portfolio) and a latest-posts
  section. Copy drafted from M23 and the owner's answers. Record the approved layout and copy in
  `docs/design/M25_LANDING_SPEC.md`; the canvas is deleted after approval (local backup in `temp/design/`).

**Done when:** the prerendered legal pages contain their content and metadata (tested); app routes are `noindex`;
staging `robots.txt` blocks indexing; the signed-in `/` redirect works; `docs/research/SEO.md` exists; the owner has
OK'd the landing design and copy.

## M27: FIRE calculator
**Goal:** a FIRE (financial independence, retire early) calculator anyone can use without signing in, with a detailed
plan from the user's real portfolio after sign-in.
**Read:** plan §21.3, `docs/research/COMPETITORS.md` (FIRE section), `docs/design/M25_LANDING_SPEC.md`.
**Needs from owner:** OK on the plan section (inputs, formulas, outputs) written in the first session.
**From M23 (ask the owner when writing the plan section):** read `docs/research/COMPETITORS.md` §6 and
`docs/research/competitors/fire-calculators.md` §4. Ask: (1) the defaults that have no source: healthcare and education
inflation (10%?), gold return (8%?), Monte Carlo volatility; (2) include the optional Monte Carlo "stress test" tab?
(3) bootstrap from the Nifty TRI history M28 stores, given the niftyindices.com terms question? Verify the EPF
withdrawal tax rules before modelling them.
**Build:**
- **Public `/fire`** (prerendered with M25a's layout and metadata helper, in the sitemap): age, retirement age, monthly
  expenses, current savings, monthly SIP, expected returns, inflation, withdrawal rate. Out: FIRE number, years to FI,
  the SIP needed, a corpus chart, and Lean, Regular and Fat variants. Computed in the browser; nothing is sent or
  stored. A "use my real portfolio" call to action to `/login`.
- **Signed-in analysis:** the current corpus, SIPs and allocation are read from the snapshot (plus manual assets when
  M19/M29 exist). The user sets a goal (target monthly expenses, retirement age). Shows the year and age they reach FI
  at today's pace, the gap to the FIRE number, the required SIP to hit their target age, and scenarios (returns,
  inflation, step-up SIP). Saved goal inputs are sealed with the household DEK.
- A pure, unit-tested calculator module shared by both pages (and by the landing page's FIRE section in M25b).
  "Approximate, not investment advice".

**Done when:** golden tests for the formulas (inflation, step-up, withdrawal rate) pass; `/fire` sends no request with
the inputs (tested headless); the prerendered `/fire` contains its content and metadata (tested); the signed-in view
matches a hand calculation for a test household; the screens are checked at 360 px and desktop, dark and light.

## M26: Blog
**Goal:** helpful articles that bring families to PocketFolio from Google and AI search.
**Read:** plan §21.2, `docs/research/COMPETITORS.md` (keywords), `docs/research/SEO.md`, `docs/design/M25_LANDING_SPEC.md`.
**Needs from owner:** a review of each draft. **A post goes live only after the owner's OK.** M25b may start while
drafts wait for review.
**From M23:** the 8 post titles and the keyword clusters are in `docs/research/COMPETITORS.md` §7, and the sources per post are in
`docs/research/competitors/keywords-communities.md` §1. Ask the owner which posts to draft first, and recheck the CAS
password rules against official sources before post 1 (published guides disagree, §3).
**Build:**
- `/blog` and `/blog/<slug>`, prerendered from Markdown in the repo with M25a's layout and metadata helper, with a
  `draft` flag that keeps a post out of the build, the sitemap and the feed. RSS feed, `Article` structured data,
  author and dates, related posts, a call to action. A small "latest posts" list that M25b's landing page reuses.
- 6–8 researched drafts, for example: how to track a family's mutual funds in one place; what a CAS statement is and
  how to download it (CAMS, KFintech, CDSL); one dashboard for every family member's PAN; LTCG harvesting; how SIP
  dates move on holidays; FIRE in India (links to `/fire`). Final topics come from M23's keyword list. Each cites its
  sources and carries "not investment advice". Screenshots use demo data only.

**Done when:** a draft never reaches the built output (tested); published posts validate as `Article`; the owner has
OK'd each post that goes live.

## M25b: Landing page build and full SEO pass
**Goal:** the public landing page that converts, and every public page readable by Google and AI search engines.
**Read:** plan §21.2, `docs/design/M25_LANDING_SPEC.md` (approved design; backup boards in `temp/design/m25a-landing/`),
`docs/research/SEO.md`.
**Needs from owner:** yes or no on installing each SEO tool reviewed in M25a (`docs/research/SEO.md`; owner,
2026-11-29: "will talk about SEO later"). The maker's note in the owner's words. OK on the built landing page on staging.
A Google Search Console property for `pocketfolio.in` (owner verifies it by DNS), done any time before M17.
**From M26 (owner, 2026-12-02):** the five blog drafts are OK'd but publish after this SEO pass. Tune each post's
title, description and H2s to the keywords most likely to rank in Google and AI search, keeping the plain language
and facts (`docs/research/BLOG_REVIEW.md`). Then set `draft: false` and the go-live date.
**Build:**
- **The landing page** as approved in M25a, prerendered on `/` for signed-out visitors: the M23 sections, product
  visuals from demo data only, calls to action to `/login`, the FIRE section (built on M27's calculator module) and the
  latest published posts from M26 (drafts never appear).
- **Metadata on every public page** (landing, `/fire`, `/blog/*`, legal): generated Open Graph and Twitter images,
  `SoftwareApplication` and `FAQPage` structured data on the landing page, a complete `sitemap.xml`, and `llms.txt`
  listing the public pages.
- **SEO audit:** run the skill installed in M25a (or Claude's own checklist if the owner said no) across every public
  page, fix what it finds, and record the result in `docs/research/SEO.md`.
- Core Web Vitals budget for the landing page (LCP, CLS, JS size), measured headless.

**Done when:** the prerendered landing HTML contains the content and metadata (tested); structured data validates on
every public page; Lighthouse SEO and accessibility scores for each public page are recorded in the plan; the landing
page is checked at 360 px and desktop, dark and light; the owner has OK'd it on staging.

## M30: Social marketing playbook (Reddit, LinkedIn, X)
**Goal:** a plan for reaching families on Reddit, LinkedIn and X, with the first posts ready.
**Read:** plan §21.11, `docs/research/COMPETITORS.md` (communities), the published blog posts.
**Needs from owner:** the owner creates the accounts and posts. **Claude never posts, comments or creates accounts.**
**From M23:** communities, sizes and promotion rules are in `docs/research/COMPETITORS.md` §7 and
`docs/research/competitors/keywords-communities.md` §3, but come from third-party directories: Reddit refused the
research tools. **First ask the owner to check each subreddit's sidebar and rules in a browser** (or OK installing the
last30days skill for Reddit only, with no browser cookies or Reddit login). Under SEBI's 2025 rules, posts are education
only.
**Build:** `docs/marketing/SOCIAL_PLAYBOOK.md`:
- **Reddit:** which subreddits, each one's self-promotion rules (read and cited), a comment-first approach, cadence,
  and what gets accounts banned.
- **LinkedIn and X:** profile setup, content pillars and a posting cadence.
- **Drafts:** the first 10 Reddit posts and comments, 5 LinkedIn articles, and 10 X posts.
- Images come from demo data only. Never use a real portfolio.

**Done when:** the playbook and drafts exist, and every subreddit rule cited has its link and the date it was read.

## M18: AMC disclosure scraper
**Read:** plan §10.3.1 (all), D10.
**Needs from owner:** none.
**Build:** the adapter framework, the top 10 AMC adapters (each with its own ⚠️ VERIFY notes at the top of the file),
`scrape_run` monitoring, and BharatStock limited to the gaps.
**Done when:** ≥ 80% of tracked equity schemes have `source='amc'` holdings by day 15 of the month.

## Phase 8: beyond mutual funds (before launch; owner request, 2026-11-26)
These extend tracking to stocks/ETFs and to manually entered instruments. The plan has no design for them yet: the
first session of each milestone writes the plan section (data model, API, UI, privacy), gets the owner's OK on it, and
only then builds. Keep the design system (plan §13), tenant guard (§9.1) and encryption (§8) as for everything else.

## M19: Manual assets: FD, PPF, EPF
**Goal:** a family adds fixed deposits, PPF and EPF by hand and sees an approximate current value and return next to
their funds.
**Read:** plan §6 (member), §8, §9.1, §10.2, §13.
**Needs from owner:** OK on the plan section written in the first session (which instruments, which inputs).
**Decided (owner, 2026-11-27, D28):** plan §21.12 is the spec and wins where the bullets below differ: assets belong
to the household with an existing member picked (no member change), only the fewest inputs (FD tenure chips, no labels),
the calculator is shared with the SPA so values are computed live, `GET /api/assets` instead of adding to
`GET /api/portfolio`, and two XIRRs (Funds & stocks, Overall).
**Build:**
- **Members without a statement.** Today a member exists only from a statement, and `member.pan_hmac` is NOT NULL (D19).
  Decide (in the plan section) between members added by hand (name, optional PAN) or assets owned by the household with
  an optional member, and migrate accordingly.
- `manual_asset` table (D1): household-scoped, inputs sealed with the household DEK (amounts are personal financial
  data). Per type: FD (principal, rate, compounding, start, maturity, payout or cumulative), PPF (yearly deposits, start
  year), EPF (balance on a date, monthly contribution). CRUD API behind the tenant guard.
- A pure, unit-tested calculator in the Worker (`lib/manual-assets.ts`): FD compound interest, PPF yearly at the
  government rate, EPF monthly at the EPFO rate. A small rate table (PPF quarterly, EPF yearly) with a user override.
  Values are labelled "approximate".
- `GET /api/portfolio` adds them at read time (no engine rebuild). Totals and asset allocation include them (Debt /
  Fixed income). Export (M14) and account deletion include them.
- Frontend: add/edit/delete forms in the existing dialog style, a section on the dashboard and in Members.

**Done when:** golden tests for each calculator (including a premature FD, a PPF with irregular deposits, and an EPF
rate change mid-year); isolation tests (another household gets 404); no plaintext amounts in D1; the screens are checked
at 360 px and desktop, dark and light.

## M29: Gold and silver (physical, SGB)
**Goal:** families add physical gold and silver and Sovereign Gold Bonds, valued daily next to their funds.
**Read:** plan §21.5, the M19 plan section, §10.4 (the ingest pattern).
**Needs from owner:** OK on the plan section (rate source, inputs) written in the first session.
**Build:**
- New `manual_asset` types (M19's table, sealed inputs, the same member model):
  - **Physical gold/silver:** grams, purity (24K/22K/18K for gold; 999 for silver), optional buy price and date.
  - **SGB:** series, units (grams), issue price, issue date. Interest 2.5% a year, paid every six months, shown as
    income. Maturity 8 years.
- A daily public gold and silver rate per gram in `pocketfolio-market` (⚠️ VERIFY the source and its terms, e.g.
  IBJA). Fallback: the per-gram price implied by gold/silver ETF NAVs already in the NAV store.
- Value = grams × rate × purity. SGB is valued at the gold rate (the redemption basis). Allocation gets a "Gold &
  silver" class. Export and deletion include them.

**Done when:** golden tests (purity, an SGB interest schedule, a missing rate day falling back), the rate ingest parses
saved public fixtures, re-runs insert 0 rows, isolation tests pass, and the screens are checked at 360 px and desktop,
dark and light.

## M20: Stock and ETF prices
**Goal:** stocks and ETFs already in CDSL statements are valued at the latest exchange price and are included in daily
returns.
**Read:** plan §10.4 (the NAV store pattern), §10.5, §20 ("Exchange prices for ETFs and stocks").
**Needs from owner:** none expected (public NSE/BSE end-of-day files); confirm the source in the plan section.
**Build:**
- An end-of-day price table in `pocketfolio-market` and an ingest job modelled on `nav-ingest` (NSE/BSE bhavcopy by
  ISIN), with ⚠️ VERIFY notes for the source format and terms.
- Track the equity ISINs seen in statements (like `tracked_scheme`).
- The snapshot values "Stocks & bonds" holdings at the latest price instead of the statement's; daily returns
  (§10.5) include them.
- Frontend: show stocks and ETFs in holdings and allocation, with the price date.

**Done when:** the ingest parses saved public files (committed fixtures), idempotent re-runs insert 0 rows, a CDSL
statement's stocks are revalued in a snapshot test, and daily returns include them.

**As built (2026-11-27):** see plan §10.4.5.
- **Source changed** (owner, 2026-11-27): NSE/BSE refuse automated clients, so prices come from Upstox's public candle
  API by ISIN. ✅ Upstox's OK received (owner, 2026-12-01).
- ETFs were already valued at their AMFI NAV (CDSL tags INF ISINs as funds), so M20 adds shares and bonds.
- **Later:** corporate actions after the newest statement (M21); stocks in XIRR once buy prices exist (M21); a rate
  limit check for Upstox in M16's load test; unused R2 price series aren't deleted by cleanup (a few KB each).

## M28: Benchmark score for funds and stocks
**Goal:** every fund and stock shows a 0–100 score for how it did against the right index.
**Read:** plan §21.4, §10.4, the engine's `market.py`.
**Needs from owner:** OK on the scoring method in the plan section written in the first session.
**Build:**
- **A category → index map** (large cap → Nifty 100, mid cap → Nifty Midcap 150, small cap → Nifty Smallcap 250,
  flexi/multi cap → Nifty 500, ELSS → Nifty 500, sectoral → its sector index, debt categories → a CRISIL-style index or
  left unscored). The fund category comes from the AMFI section headers (⚠️ VERIFY that the M9 parse keeps them).
- **Index history:** TRI series from niftyindices.com (⚠️ VERIFY access and terms). Fallback: the NAVs of a direct-plan
  index fund for each index from the NAV store, like the existing Nifty 50 benchmark (`market.py`).
- **Score:** rolling 1/3/5-year excess returns, the share of rolling periods beaten, and downside capture, combined
  into 0–100, plus a plain line like "Beat Nifty Midcap 150 in 7 of 10 rolling years". A fund with less than 1 year of
  history isn't scored. Stocks are scored against Nifty 50 and their sector index, using M20 prices (history backfill
  ⚠️ VERIFY).
- Scores are market data (the same for everyone), computed nightly in the market DB, not per household. Shown in the
  holdings list and the fund dialog, with "not investment advice".

**Done when:** golden tests for the score on synthetic series, the category map covers every equity category in the
current AMFI file, and the screens are checked at 360 px and desktop, dark and light.

**As built (2026-11-27):** see plan §21.4. Index data from niftyindices.com (owner getting consent, M17); the method
follows Morningstar (MRAR γ=2) and freefincal (rolling consistency) after research; 3-year minimum; 10-year stock
history. **Later:** cleanup of score rows for keys unseen 90 days; sector lines fill in as disclosures arrive; check
regular plans and category changes after the first month on staging.

## M21: Stock gains: buy prices and corporate actions
**Goal:** gains, XIRR and capital-gains tax for stocks and ETFs, as for funds.
**Read:** plan §10.2, the engine's `analysis.py` (FIFO, LTCG), and the M20 section.
**Needs from owner:** which brokers to support first (tradebook formats), and OK on the plan section.
**Build:**
- CDSL statements carry holdings but usually no buy prices. Add one or both: a broker tradebook / P&L import (one
  parser per broker, in the engine, same privacy rules as statements) and a manual average buy price per holding.
- Corporate actions, **hybrid** (owner, 2026-11-27, plan §21.6): splits and bonuses after the statement date are
  applied automatically from NSE's public corporate-action file (⚠️ VERIFY the source), adjusting units and cost.
  Dividends are shown as income. Mergers, demergers and MF scheme mergers aren't computed: they show a banner, "X merged
  into Y. Upload a newer statement to update it.
- Reuse the FIFO and LTCG/STCG logic for listed equity.

**Done when:** golden tests for FIFO with a split and a bonus, a split after the statement date applied, a merger showing
the banner (no change to units), a parser test per supported broker on synthetic files, and private tradebooks checked
with counts only.

**Later** (M21): tax P&L import (Zerodha, Angel One, Upstox) for charges and older years; parsers for Kotak, HDFC
Securities, SBI Securities and Motilal Oswal once a real header is available; shares bought after the newest statement
that it doesn't hold yet; BSE-only corporate actions; ETF grandfathering (needs the 31 Jan 2018 NAV of ETFs); rights
issues and buybacks; mergers computed from the scheme ratio; tradebook trades in the Transactions list.

## M16: Hardening and load tests
**Read:** plan §11, §16 (Load row), §3.5, §17 Phase 6.
**Needs from owner:** an OK to run load tests on staging (synthetic users and fixture PDFs only).
**Build:**
- All fair-use limits and 429 copy, the "Coming soon" states (D8, D9), security headers / CSP, dependency audit.
- Alerts: DLQ, engine 5xx, D1 overloaded, stuck queued jobs, usage.
- **Load tests:** a 2,000-upload burst, a 5,000-household nightly prebuild, polling. Set pool caps and
  `max_concurrency` from the results. Write the measured drain time and cost into plan §3.5 and §18.

**Order:** after M21, just before launch (owner, 2026-11-26), so the load tests and hardening cover everything that
ships, including the AMC scraper (M18), manual assets (M19), stock prices (M20) and stock gains (M21), and the M22–M30
additions: the public pages (landing, blog, `/fire`) get CSP and caching checks, and the load test includes them.

**Done when:** the whole §16 table is green on staging, and the load-test numbers are recorded.

## M31: Cost per user and pricing study
**Goal:** know what one user costs per year, to set future prices, and decide the AI analysis model.
**Read:** plan §3.6, §18, §21.8, §21.9, the M16 load-test numbers.
**Needs from owner:** read-only access to the Cloudflare usage dashboard numbers (Claude reads them through the API with
the existing token). OK on the recommendation.
**Order:** after M16 (owner, 2026-11-27), so it uses measured numbers, not estimates.
**From M23:** competitor prices are in `docs/research/COMPETITORS.md` §2 (free, ₹499, ₹999 + ₹749 per member, ₹1,499, ₹2,500, ₹2,999,
₹18,000+), and what paid tiers sell (tax pack, family view, scores, FIRE, AI) is in §1.5. The study also answers the landing
page's FAQ 6 (M25a), "how do you make money?".
**Build:** `docs/research/COST_AND_PRICING.md`:
- Cost per user per year at 1k, 10k and 100k users, by line item (containers, D1, R2, queues, email, BharatStock,
  domains), from the load tests and staging usage. Update plan §18.
- **AI analysis cost:** Workers AI vs the Claude API vs none, measured on synthetic portfolios (tokens in/out, cost per
  analysis, quality notes), with a recommendation. Plan §21.8 records the decision.
- Pricing options (free tier limits, paid tiers, a family plan) compared with M23's competitor prices. D7 (free at
  launch) stays unless the owner changes it.

**Done when:** the document exists with sources for every price, §18 is updated, and the owner has decided on AI.

## M17: Production launch
**Order:** last, after M21 (owner, 2026-11-26), so everything is built before go-live.
**Read:** plan §7.2, §17 Phase 6 launch checklist, §19.
**Needs from owner** (the most owner work of any milestone):
- Google consent screen brand verification and "In production", plus a production client ID.
- Cloudflare Email Service daily-quota increase approved (Limit Increase Request form).
- Legal review done.
- Production approval in the GitHub environment.
- ✅ Exchange prices (M20, plan §10.4.5): Upstox's OK to use its public candle API in PocketFolio (received, owner
  2026-12-01).
- ✅ Index levels (M28, plan §21.4): NSE Indices' written consent for automated collection from niftyindices.com
  (received, owner 2026-12-01).
- ✅ Corporate actions and symbols (M21, plan §21.6): NSE's OK for automated use of its corporate-action API and
  `EQUITY_L.csv` (received, owner 2026-12-01).
- Broker files (M34 and M21, plan §21.13 and §21.6): no parser has read a real broker file yet; each was built from a
  known layout and tested on synthetic files. Upload one real file per broker on staging (or put it in git-ignored
  `engine/tests/private/`); Claude reports ok/fail and row counts only. For a broker not supported yet, its header row
  (column names, no values) is enough to add it. In this order:
  1. **Confirm**: Groww holdings statement (layout from the owner's file) and Zerodha holdings statement and tradebook
     (researched, high confidence).
  2. **Add**: Angel One and Upstox holdings statements (not supported: the columns couldn't be found). Angel One is
     the biggest gap (70 lakh clients).
  3. **Confirm**: tradebooks from Groww and Paytm Money (high confidence); Angel One and Upstox (medium-high: column
     order unsure); ICICI Direct (medium: column order unconfirmed, its own stock codes matched by name); Dhan
     (daily totals, not single trades).
  4. **Add when a header row comes in**: holdings statements from ICICI Direct (its export found has no buy price),
     HDFC Sky, Kotak Neo, 5paisa, SBI Securities and Motilal Oswal; tradebooks from Kotak, HDFC Securities, SBI
     Securities and Motilal Oswal.
  Dhan's holdings statement has no buy price: its shares show "Add buy price" whatever is done.

**Build:**
- Create production resources (like M4), set the secrets, run the production migrations.
- Deploy through the manual production job.
- Smoke test: sign-in, QR device link, upload, dashboard, export, delete with a test account.
- Usage alerts on.
- Public pages (M25a, M27, M26, M25b): the production sitemap is submitted in Search Console, and `robots.txt` allows indexing in
  production only (staging stays `noindex`).

**Done when:** the launch checklist in plan §17 Phase 6 is ticked, and the owner confirms go-live.

## Phase 10: after launch
These ship after go-live (owner, 2026-11-27). The admin panel is last.

## M32: AI portfolio analysis
**On hold (owner, 2026-12-03, M31):** no AI review for now. If it comes back, M31's study (§5) has the measured
models and the eval harness (`worker/scripts/ai-eval/`). Re-check the Workers AI model list first.
**Goal:** a plain-language review of the family's portfolio (allocation, overlap, costs, risks, goals).
**Read:** plan §21.8, `docs/research/COST_AND_PRICING.md` (M31).
**Needs from owner:** the model decision from M31. If the owner wants it before launch, it moves before M17 and gets
its own hardening checks (rate limits, CSP, load).
**Build:**
- Data minimisation: the model gets holdings, weights, returns, categories and costs only. Never names, PANs, folios,
  emails or statement text. Prompt and answer aren't logged.
- If the provider is a new processor (anything outside Cloudflare), update the privacy notice and bump
  `consentVersion` (M14), and add the processor to the export/privacy pages.
- ⚠️ VERIFY with the lawyer: SEBI investment-adviser rules for automated suggestions. Wording stays educational, "not
  investment advice", with no buy/sell calls.
- A per-user quota in `quota` (§11) and a cached result per snapshot.

**Done when:** a test proves that no identity field reaches the model request, the quota holds, and the result is
cached per snapshot.

## M33: Admin panel
**Goal:** the owner runs and supports the service without ever seeing anyone's financial data.
**Read:** plan §21.9, §11, §12.
**Needs from owner:** the admin email(s) in the `ADMIN_EMAILS` secret. The list of extra features, decided before the
milestone starts.
**Order:** last, after launch (owner, 2026-11-27).
**Build:**
- `/admin`, only for signed-in users whose email is in `ADMIN_EMAILS` (allowlist only, owner's choice). Everyone else
  gets 404.
- **System health:** queues and DLQ, stuck jobs, engine errors, NAV ingest, the AMC scraper, BharatStock budget, email
  sends.
- **Usage counts:** signups, active users, uploads per day, parse failure rate, retention. Aggregates only.
- **Support actions:** look up a user by email and see counts only (members, statements, last active, quota use), then
  suspend, reset quotas or delete the account (M14's flow).
- **Limits and feature flags:** fair-use limits and feature switches, stored in D1 and read through a cached config.
- Every admin action writes an `audit_event`.

**Done when:** a test proves that no admin endpoint returns a name, PAN, amount, holding or folio; non-admins get 404;
every action is audited.

---

## Order notes
- **Why this order:**
  - Risky unknowns first: the engine in a container (M1), the pool (M2), pdf.js in a Worker (M3).
  - Then the secure foundations (M5–M6), before any user data flows (M7+).
  - Market data (M9) comes before snapshots (M10), because builds need NAVs.
  - M13 (QR device login) comes after the installable app (M15), so it's built against the installed app too.
  - M18–M21 add the AMC scraper and the beyond-mutual-fund features.
  - Then M16 proves everything holds under load, and production launch (M17) is last (owner, 2026-11-26).
  - **M22–M33 (owner's todo, 2026-11-27; order chosen by Claude for ease and dependencies):**
    - M22 (disposable emails) is the smallest, so it goes right after M15.
    - M23 (research) comes before M24 (redesign), because the redesign and the landing copy use its findings.
    - **Owner, 2026-11-27:** M23–M27 and M30 come after M21 and before M16, so the research and the redesign see every
      feature. M13 (QR login) and M18–M21 are built in the current design, and M24 restyles their screens along with
      the rest. M15's icons and screenshots are still redone in M24.
    - M25a builds the prerendered public pages, layout and metadata that M27 (`/fire`) and M26 (blog) reuse, and gets
      the landing design approved with the FIRE and blog sections in it. M27 comes before M26: it has one owner stop
      (its plan section), the blog's FIRE post links to it, and the blog's per-post reviews are the slowest step. M25b
      builds the landing page and runs the SEO audit last, so it covers every public page (owner, 2026-11-29). These
      come before launch (owner). M30 (social) was first placed after them too, then moved to right after M17
      (owner, 2026-12-02): the social posts start once the app is live, so they link to production pages.
    - M29 (gold/silver) reuses M19's manual-asset model. M28 (score) needs M20's stock prices, so it comes after M20.
    - M31 (cost and pricing) needs M16's measured numbers (owner), and decides M32's AI model.
    - M32 (AI) and M33 (admin) come after launch (owner: admin last).
  - Dropped from the todo: a captcha on email sign-in. Turnstile is already there since M5 (invisible unless Cloudflare
    suspects a bot), and the owner is fine with it (2026-11-27).
- **What can move:** M9 can start any time after M7, M13 any time after M5, and M15 any time after M10. M22 and M23
  can start any time. M30 any time after M17. M32 before M17 if the owner decides so in M31. Keep the table order
  unless the owner asks otherwise.
- **Owner inputs, by first milestone that needs them:** M0 branch OK · M4 Cloudflare Paid + token + domain · M5 Google
  clients + Email Sending domain (✅) + test emails · M10 R2 read-only token · M11 BharatStock OK · M14 legal details ·
  M19/M21 OK on their plan sections (M21 also the brokers) · M24 OK on the design direction and the final look · M25a
  answers to the copy questions, the SEO skill install and OK on the landing design · M25b OK on the landing page on
  staging, Search Console verified before M17 · M26 OK per blog post · M27/M28/M29
  OK on their plan sections · M16 load-test OK · M31 AI decision · M17
  Google production, email quota increase, go-live approval (legal review deferred ~6 months after launch, owner
  2026-11-26) · M30 the owner creates the accounts and posts · M33 `ADMIN_EMAILS` and the extra admin features.
