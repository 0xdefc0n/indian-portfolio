# PocketFolio: cost per user and pricing study (M31)

Written 2026-12-03 for the owner. It answers three questions: what one family costs to run per year, which model
should write the AI portfolio review (M32), and what pricing could look like later. Plan §18 and §21.8 point here.

Money is in US dollars where Cloudflare and Anthropic bill in dollars, converted at **₹92.99 per $1** (ECB reference
rate, 2026-12-02, via `api.frankfurter.dev`). Taxes on the invoices (for example GST on imported services) are not
included.

---

## 1. Summary

- **Running cost, before AI: about ₹9 per family per year at 1,000 families, ₹3 at 10,000 and ₹1.80 at 100,000.**
  That is $8, $27 and $159 a month in total. Most of the 1,000-family bill is the fixed $5 Workers Paid fee. At
  100,000 families no single line dominates: engine containers ($65), email ($34), Workers Logs ($22) and R2 writes
  ($18) are the largest.
- **AI review:** the cheapest model that got every planted issue right and did the arithmetic correctly is
  **DeepSeek V4.1 Flash on Workers AI, at about $0.004 (₹0.40) per review**. GLM-5.3 on Workers AI wrote the best
  reviews but costs 8× more ($0.03). Claude was not measured (no API key, owner's choice). From its prices, Claude
  Haiku 5.5 would cost $0.001–0.003 per review, but it would add a new data processor.
- **At 12 reviews a family per year, the AI costs more than everything else put together** ($0.05 a family per
  year with DeepSeek, against $0.02–0.10 for the rest). A per-family quota and one cached review per snapshot (plan
  §21.8) keep it bounded.
- **Pricing:** at under ₹15 per family per year, including AI, free with fair-use limits (D7) is affordable well past
  10,000 families. The recommendation is to stay free at launch and look again at 10,000 active families or six
  months after launch. If a paid tier comes, it should be one optional plan around ₹499 a year that sells extras. The
  family view stays free. §6 has the options.
- **Owner's decisions (2026-12-03, §8):** no AI review for now (M32 on hold), and D7 stays.

---

## 2. Method and sources

**Prices** come from the vendors' own pages, read on 2026-12-03:

| What | Price used | Source |
|---|---|---|
| Workers Paid | $5/month minimum | [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| Worker requests | 10M/month included, then $0.30 per million | same |
| Worker CPU | 30M CPU-ms/month included, then $0.02 per million ms | same |
| Workers Logs | 20M events/month included, then $0.60 per million | same |
| D1 | 25B rows read, 50M rows written, 5 GB included; then $0.001/M read, $1.00/M written, $0.75/GB-month | same |
| Durable Objects | 1M requests and 400,000 GB-s included; then $0.15/M requests, $12.50/M GB-s | same |
| Queues | 1M operations included, then $0.40 per million | same |
| Static assets (the app shell, landing, blog) | free and unlimited | same |
| Containers | 25 GiB-h memory, 375 vCPU-min, 200 GB-h disk included; then $0.0000025/GiB-s, $0.000020/vCPU-s, $0.00000007/GB-s. Memory and disk are billed for every second an instance is awake, CPU only while it works | [Containers pricing](https://developers.cloudflare.com/containers/pricing/) |
| Instance sizes | `basic` ¼ vCPU, 1 GiB, 4 GB; `standard-2` 1 vCPU, 6 GiB, 12 GB | same |
| R2 | 10 GB, 1M Class A, 10M Class B free; then $0.015/GB-month, $4.50/M Class A, $0.36/M Class B; deletes free; no egress fee | [R2 pricing](https://developers.cloudflare.com/r2/pricing/) |
| Email Service | 3,000 emails/month included, then $0.35 per 1,000 | [Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/) |
| Workers AI | 10,000 Neurons/day free (also on Workers Paid), then $0.011 per 1,000 Neurons; per-model token prices in §5 | [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| Claude API | Haiku 5.5 $0.10/$0.50, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20 per million input/output tokens; Batch API half price | [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Razorpay | 2% per payment (UPI, cards, netbanking), plus 18% GST on that fee | [Razorpay pricing](https://razorpay.com/pricing/) |
| BharatStock | free plan, 50 calls/day (M11). Shared by all users, so it doesn't grow with them | owner, M11 |
| Turnstile, Google sign-in, mfapi.in, AMC sites, niftyindices.com, NSE, Upstox candles | $0 | plan §18, M20/M21/M28 notes |
| `pocketfolio.in` renewal | **placeholder ₹1,000/year**: the registrar invoice isn't visible to Claude | owner to replace |

**Usage** comes from staging, read through Cloudflare's GraphQL analytics API with the existing read-only token
(the billing endpoints return 403 to it, so the bill is rebuilt from usage × the prices above):

- **Quiet days** (2026-11-28 to 2026-12-01: crons only, almost no users) show the fixed load of the market-data jobs:
  about 0.7–1.1M market-D1 rows read and 35–165k written a day, 2–3 s of Worker CPU, and under 100 queue operations.
  All of it is inside the included amounts.
- **The M16 load-test day** (2026-12-02), cut into 5-minute windows, separates the scenarios. Each unit below is the
  window's total divided by the number of jobs in it:

| Unit (MEASURED) | Value | Window |
|---|---|---|
| Status poll | 8.5 D1 rows read, 0.75 queries, 5.7 ms Worker CPU | 18:10–18:20 UTC, 103,837 polls |
| Nightly rebuild, per household | ~4,000 market-D1 rows and ~80 app-D1 rows read, ~5.4 rows written, 24 ms Worker CPU, ~5 queue operations, 1.8 R2 Class A and 8.3 Class B operations | 17:10–17:50 UTC, 5,000 households |
| Nightly rebuild, containers | $0.08 per 5,000 households (plan §3.5) | same |
| Upload burst, containers | $0.09 per 2,000 uploads with their builds (plan §3.5) | 16:50–17:10 UTC |
| Storage per synthetic household | ~6 KB in D1, ~19 KB in R2 | D1 and R2 storage after the tests |

The synthetic statement is small, so per-household storage and engine CPU are taken at several times the measured
values (§3).

The model is [`cost-model.py`](cost-model.py) (standard library only; `python3 docs/research/cost-model.py` prints
every table in §4 and §5). Once production has a month of real traffic, re-run it with the real figures.

---

## 3. What one family uses in a month (assumptions)

"Family" means an active household, one that signs in during the month. Households that stopped using the app cost
only their stored bytes, which is close to nothing.

| Item | Per family per month | Basis |
|---|---|---|
| Uploads | 2 | plan §18 (a monthly CAS plus an occasional broker file) |
| Nightly rebuilds | 15 | plan §18 (about half the days: families active in the last 7 days) |
| API calls | 250 | 8 dashboard visits × ~25 calls, plus ~20 status polls per upload |
| D1 rows read per API call | 30 | 3.5× the measured poll, since dashboard calls do more |
| Worker CPU per API call | 6 ms | measured poll: 5.7 ms |
| Per upload | 150 ms Worker CPU (pdf.js check), 100 D1 rows written, 3 R2 writes, 5 Durable Object calls | plan §3.5 and the code paths |
| Engine work per upload | 1.5 vCPU-s parse (`standard-2`), 0.5 vCPU-s build (`basic`) | plan §3.3, upper end |
| Sign-in emails | 1 | sessions last 30 days, rolling; Google sign-in sends none, so this is on the safe side |
| Log events per Worker call | 2 | observability is on at 100%: the call itself plus about one log line |
| Stored data | 50 KB D1, 100 KB R2 | ~8× and ~5× the synthetic measurement, for real multi-year statements |

**Containers** are modelled from how they're billed. An `EngineFast` instance (`standard-2`) wakes for an upload and
sleeps 60 s after its last request, and `EngineBatch` (`basic`) does the same for the build that follows. Uploads
arrive over 16 waking hours a day. At 1,000 families most uploads find no instance awake, and each costs about
$0.001 of awake memory. At 100,000 families one instance stays awake almost all day and serves many uploads.
Nightly rebuilds use the measured $0.000016 per household.

---

## 4. Cost per family per year

| Line item (per month) | 1,000 families | 10,000 families | 100,000 families |
|---|---|---|---|
| Workers Paid base | $5.00 | $5.00 | $5.00 |
| Worker requests | included | included (~2.9M) | $5.58 |
| Worker CPU | included | included | $3.82 |
| Workers Logs | included | included | $22.32 |
| D1 (reads, writes, storage) | included | included | $0.11 |
| R2 (storage, writes, reads) | included | included | $17.96 |
| Queues | included | included | $3.19 |
| Durable Objects | included | included | $0.77 |
| Email Service | included | $2.45 | $33.95 |
| Containers: uploads and their builds | $1.92 | $16.39 | $40.96 |
| Containers: nightly rebuild | $0.24 | $2.40 | $24.00 |
| Domain (placeholder) | $0.90 | $0.90 | $0.90 |
| BharatStock, Turnstile, Google, public data sources | $0 | $0 | $0 |
| **Total per month** | **$8.05** | **$27.13** | **$158.55** |
| **Total per year** | **$97** | **$326** | **$1,903** |
| **Per family per year** | **$0.097 = ₹9.0** | **$0.033 = ₹3.0** | **$0.019 = ₹1.8** |

**What this means:**
- The bill grows much more slowly than the user count. Ten times the families costs about 3.4× (1k → 10k) and 5.8×
  (10k → 100k), because the $5 base and awake engines are shared.
- This replaces plan §18's estimate of $7–10 and $32–38 a month. The 10k figure is a little lower because the
  measured nightly rebuild is cheap, and because the engine is now modelled from its 60 s sleep rather than "awake
  12 h a day".
- **Heaviest possible family** (fair-use maximum: 100 uploads a month, each finding no engine awake): about $0.12 a
  month, or ₹134 a year. Fair use (plan §11) caps the worst case.
- **A 10,000-family burst** still adds about $1 (plan §3.5).

**What would move the numbers, cheapest fix first:**
1. **Workers Logs** ($22/month at 100k): log a sample of successful calls (`head_sampling_rate`) and keep every
   error. This is a one-line setting.
2. **Email** ($34/month at 100k): mostly magic links. More Google sign-ins and the 30-day rolling session already
   help. Nothing to do before 10k families.
3. **R2 writes on the nightly rebuild** ($12 of the $18 at 100k): every rebuild writes `snapshot.bin`. Skip the write
   when the new snapshot is byte-identical to the stored one.
4. **Containers:** already near the floor. Running `EngineFast` on `basic` (plan §18's "biggest lever") would save
   about $10–30/month at 10k–100k, at the cost of slower uploads. Not worth it at these sizes.
5. **D1 polling headroom** (M16 finding) is about speed, not money: D1 reads stay far inside the 25B included.

None of these is needed for launch. They go under M17's "watch after launch" and the first month's review.

---

## 5. AI portfolio review: which model

### 5.1 Setup

- **Two synthetic families**
  ([`worker/scripts/ai-eval/portfolios.json`](../../worker/scripts/ai-eval/portfolios.json)), in the data-minimised
  shape of plan §21.8: holdings, weights, returns, categories, expense ratios, overlap and age bands, with no names,
  PANs, folios or emails. Amounts are invented; fund and company names are public.
  - **A:** a couple in their 30s, 9 holdings, ₹42 lakh.
  - **B:** a family of four including retired parents, 24 holdings, ₹1.86 crore.
- **Planted issues** a good review should find:
  - A: two regular-plan large-cap funds with 61% overlap; three regular plans costing ~₹12,500 a year more than
    direct; Reliance held both directly and through funds; 40% of one member's money in a small-cap fund; an ELSS
    lock-in; a ₹4.2 crore goal at 10%.
  - B: three Nifty 50 index funds (99% overlap); a 65–69 member at 71% equity with ~30% in one small-cap fund; the
    retired members' regular plans (~₹56,000 a year in fees); tiny leftover holdings; Yes Bank at −71%; an SGB that
    matures in 2027.
- **One instruction prompt** ([`worker/scripts/ai-eval/prompt.md`](../../worker/scripts/ai-eval/prompt.md)): education,
  not advice; no buy/sell/switch calls; use only the given numbers; 7 fixed headings; under 700 words.
- **Harness:** [`worker/scripts/ai-eval/run.ts`](../../worker/scripts/ai-eval/run.ts) calls the models through a local
  `wrangler dev` Worker with an AI binding. The API token has no Workers AI REST permission; the binding works without
  it. One run per model per family, on 2026-12-03. Latency includes the hop from this machine in Europe.
- **The answers** are in [`ai-eval-answers/`](ai-eval-answers/), so they can be read side by side. They are synthetic.

### 5.2 Results (Workers AI, measured)

| Model | Tokens in / out (A; B) | Cost per review | Time | Quality on the planted issues |
|---|---|---|---|---|
| **GLM-5.3** (`@cf/zai-org/glm-5.3`) | 1,147 / 8,099; 2,170 / 5,641 | **$0.028–0.037** | 43–54 s | **Best.** Found every planted issue, and its own arithmetic was right (m2's 40% small-cap share, the ₹12,500 and ₹56,000 fee figures, the SIP total). No advice. Needs a 16k output cap: at 4k it spent everything on reasoning and returned nothing |
| **DeepSeek V4.1 Flash** (`@cf/deepseek-ai/deepseek-v4.1-flash-1017`) | 1,227 / 3,913; 2,316 / 2,434 | **$0.0036–0.0051** | 18–28 s | **Very good.** Found every planted issue; fee and index-fund totals right; careful about what the data can't show; no advice. Added direct and look-through Reliance into one 14.6% (the data was ambiguous) |
| GPT-OSS-120B | 1,189 / 2,766; 2,202 / 2,075 | $0.0023–0.0025 | 39–54 s | **Not usable.** Stated an outdated tax rule (10% LTCG above ₹1 lakh); its goal projection was wrong (said "short of target" when the inputs project well past it); suggested products ("add a diversified index fund"); went over the word limit |
| Gemma 4 26B | 1,288 / 1,939; 2,444 / 2,350 | $0.0007–0.0009 | 47–53 s | Shallow but mostly right. Missed the fee arithmetic; said three members hold index funds (it's two) |
| Llama 4 Scout | 1,124 / 802; 2,122 / 679 | $0.0010–0.0012 | 15–16 s | **Not usable.** Read ₹1.86 crore as ₹18.64 crore and concluded the family was already past its goal |
| Mistral Small 3.1 | 1,307 / 733; 2,515 / 677 | $0.0009–0.0013 | 12 s | **Not usable.** Goal read as ₹95 crore; invented a "₹1.1 lakh savings" figure; came close to a sell call on Yes Bank |
| Qwen3.8 27B | – | – | timed out at 120 s | Not usable as a synchronous call |

Neurons per review: DeepSeek 320–460 and GLM-5.3 2,300–3,300, so the free 10,000 a day covers about 25 DeepSeek or 3
GLM reviews a day.

### 5.3 Claude (estimated, not measured)

The owner chose not to add an API key for this study, so these figures come from the published prices only:
- **Input:** the Workers AI prompt sizes × 1.3, because Anthropic says its newer tokenizer makes ~30% more tokens. That
  gives ~1,600 (A) to ~3,100 (B) tokens.
- **Output:** a ~700-word answer (~1,300 tokens) plus 0–3,000 thinking tokens.

| Model | Cost per review | Notes |
|---|---|---|
| Claude Haiku 5.5 | $0.0008–0.0025 | Cheaper than DeepSeek on Workers AI at the same token counts. Quality not measured |
| Claude Sonnet 5.5 | $0.016–0.049 | About GLM-5.3's price |
| Claude Opus 5.5 | $0.032–0.098 | |

The Batch API halves these, but a batch can take hours, which doesn't suit a review the user just asked for.

### 5.4 Privacy and legal difference

- **Workers AI** runs on Cloudflare, which is already PocketFolio's processor. Cloudflare's
  [data-usage page](https://developers.cloudflare.com/workers-ai/platform/data-usage/) says it doesn't train on
  Workers AI content and "does not retain inputs or outputs after they are no longer needed to process the request".
  The open-weight models (DeepSeek, GLM) run on Cloudflare's servers, and nothing goes to their makers.
  Result: **no new processor, no privacy-notice change, no `consentVersion` bump.**
- **The Claude API** makes Anthropic a new processor. That means a privacy-notice update, a `consentVersion` bump
  (M14), the processor named on the export and privacy pages, and a look at Anthropic's data-retention terms for the
  notice. M32 lists these steps.
- Either way, the SEBI question (automated suggestions and the investment-adviser rules) stays an M32 item with the
  lawyer (plan §21.8).

### 5.5 What AI adds per family per year

Reviews are made only on request, cached per snapshot (plan §21.8), and capped by a per-family quota.

| Model | 4 reviews/year | 12 reviews/year | At 100,000 families, 12/year |
|---|---|---|---|
| DeepSeek V4.1 Flash (Workers AI) | $0.018 (₹1.6) | $0.053 (₹4.9) | ~$440/month |
| GLM-5.3 (Workers AI) | $0.13 (₹12) | $0.39 (₹37) | ~$3,300/month |
| Claude Haiku 5.5 (estimate) | $0.003–0.010 | $0.010–0.030 | ~$80–250/month |
| Claude Sonnet 5.5 (estimate) | $0.06–0.20 | $0.19–0.59 | ~$1,600–4,900/month |

At 12 reviews a year, AI is the largest single cost. The quota matters more than the choice between the two good
Workers AI models. A starting quota of **2 reviews a family per month** keeps the worst case at 24 a year (DeepSeek:
₹10).

### 5.6 Recommendation

**Use DeepSeek V4.1 Flash on Workers AI, with GLM-5.3 as the fallback, as config values.**
- It found every planted issue at about $0.004 a review, and adds no new processor.
- Run it as a queued job, like uploads, because it takes 20–30 s. The SPA polls for the result, and the review is
  cached per snapshot.
- Keep the model ID in config and the eval harness in the repo. Workers AI retires models: the probe for this study hit
  a model deprecated on 2026-05-30. A replacement can then be checked against the same two families before switching.
- **Claude Haiku 5.5** is the alternative worth measuring if quality on real families disappoints. It would likely
  cost less per review, but it needs an API key, a measured run and the privacy steps above.

The owner decides (§8). The decision is recorded in plan §21.8 and D26.

---

## 6. Pricing

### 6.1 What others charge (M23, `COMPETITORS.md` §2)

| Price per year | Who | What the money buys |
|---|---|---|
| Free | INDmoney, Kuvera, Groww, Zerodha, MF Central, Wealthy, MFPA | They earn from broking, loans, distribution or ads. Tracking feeds that |
| ₹499 | Velthian Pro (free in early access) | Tax and AI features |
| ₹999 + ₹749 per member | PowerUp Elite | Advice (SEBI RIA) for the family |
| ₹1,499 | Portfolio360 Pro (founder ₹9,999 once) | **The household view** is Pro-only |
| ₹2,500 | NaviPlan | Desktop software |
| ₹2,999 | Tickertape Pro | Research and screeners |
| ₹18,000+ | MProfit | Multi-PAN family and HNI tracking |

What paid tiers sell (M23 §1.5): tax packs, a gated family view, scores and advice, goals/FIRE, and AI. PocketFolio
already gives away the family view, scores (M28) and FIRE (M27).

### 6.2 What it costs PocketFolio

Running cost plus 4–12 DeepSeek reviews a year:
- **1,000 families:** ₹11–14 a family a year.
- **10,000 families:** ₹5–8.
- **100,000 families:** ₹3.5–7.

At 10,000 families that's about $42–71 a month (₹3,900–6,600).

### 6.3 Options

| Option | Revenue | Fit with PocketFolio | Notes |
|---|---|---|---|
| **A. Free with fair-use limits** (D7, today) | none | Matches the landing promise and FAQ 6 | Affordable: the owner pays ~₹6,600 a month at 10,000 families |
| **B. Free + one optional "Plus" plan, ~₹499/year** | After Razorpay's 2% + GST on the fee (2.36%), ₹487 a subscriber. At 10,000 families (~₹79,000 a year), ~165 subscribers (under 2%) cover the bill | Good, if Plus sells extras that cost money or work to build: more AI reviews than the free quota, the tax pack (a later feature), PDF reports. **The family view, scores and FIRE stay free**: they are what sets PocketFolio apart from Portfolio360 | Needs payments, GST advice from an accountant, and refund and cancellation terms in the legal pages |
| C. Family plan priced per member (like PowerUp) | per-member fees | Poor: "your whole family's wealth in one place" is the product | Rejected |
| D. One-time supporter / founder payment (₹1,999–2,999) | one-off | Fine as a "support the project" button, no features gated | Cheap to run; doesn't cover growth on its own |
| E. Paid only (~₹999/year) | per user | Poor: the big apps are free, and growth would stall | Rejected |

### 6.4 Recommendation

- **Keep D7: free at launch, no billing.** The cost doesn't force a price.
- **Ship the AI review free, inside the quota.** At about ₹0.40 a review, even the 24-a-year maximum is ₹10 a family.
- **Look again at 10,000 active families, or 6 months after launch, whichever comes first,** using real usage from
  the first months. If money is needed then, use option B (one Plus plan around ₹499/year, family view free), with
  option D as a lighter first step.
- **FAQ 6 needs no change:** "free to use today; some extra features may become paid later; we will say which before
  that happens" is still true. The owner may add one sentence if they want to be open about the cost, for example:
  "Running PocketFolio costs a few rupees per family a year, which we pay ourselves."

---

## 7. Limits of this study

- Usage per family is assumed (§3) until production has a month of data. The load tests measure cost per unit of work,
  not how often real families do that work.
- The synthetic statement is small. Real multi-year statements cost more engine CPU and storage; §3 allows 5–8×, and
  even 10× wouldn't change a line item by more than a few dollars a month at 10k.
- D1 latency from India wasn't measured (M16 follow-up for M17). It affects speed, not cost.
- The AI quality comparison is two synthetic families, one run each. It is enough to rule models out, not to tell
  DeepSeek from GLM-5.3 reliably. M32 should run more families before shipping.
- Claude's figures are estimates from prices (owner's choice), with no quality data.

## 8. Owner's decisions (2026-12-03)

1. **AI review: dropped for now.** The owner chose "none" over the recommended DeepSeek V4.1 Flash, so M32 is on hold
   and §5.5–5.6 only matter if it comes back. If it does, start from §5.6: the harness and the two synthetic families
   are in the repo, and the Workers AI model list must be checked again first, because models get retired.
2. **Pricing:** D7 stays as it is: free with fair-use limits, no billing. The review trigger in §6.4 (10,000 active
   families or 6 months after launch) is a recommendation the owner hasn't confirmed. Without AI, the cost is the
   §4 figures alone: ₹9, ₹3 and ₹1.80 a family a year at 1k, 10k and 100k families.
3. **Still open:** the domain renewal price for the table, to replace the ₹1,000 placeholder whenever convenient.
