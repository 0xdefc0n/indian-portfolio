"""M31 cost model: cost per user per year at 1k, 10k and 100k users (docs/research/COST_AND_PRICING.md).

Run: python3 docs/research/cost-model.py   (stdlib only; prints the tables used in the document)

"User" here means an active household (it signs in during the month). Unit numbers come from the M16 load tests on
staging (Cloudflare GraphQL analytics, 2026-12-02, sliced by 5-minute windows) and are marked MEASURED; the rest are
ASSUMED and listed in the document. Prices: Cloudflare and Anthropic pricing pages, read 2026-12-03.
"""

import math

USD_INR = 92.99  # ECB reference rate 2026-12-02 (api.frankfurter.dev)

# --- Prices (USD) ------------------------------------------------------------------------------------------------------
P = dict(
    workers_base=5.0,
    req_incl=10e6, req_per_m=0.30,
    cpu_incl_ms=30e6, cpu_per_m_ms=0.02,
    logs_incl=20e6, logs_per_m=0.60,
    d1_read_incl=25e9, d1_read_per_m=0.001,
    d1_write_incl=50e6, d1_write_per_m=1.00,
    d1_store_incl_gb=5, d1_store_per_gb=0.75,
    r2_store_incl_gb=10, r2_store_per_gb=0.015,
    r2_a_incl=1e6, r2_a_per_m=4.50,
    r2_b_incl=10e6, r2_b_per_m=0.36,
    q_incl=1e6, q_per_m=0.40,
    do_req_incl=1e6, do_req_per_m=0.15,
    email_incl=3000, email_per_k=0.35,
    c_mem_incl_gibh=25, c_mem_per_gibs=0.0000025,
    c_cpu_incl_vcpus=375 * 60, c_cpu_per_vcpus=0.000020,
    c_disk_incl_gbh=200, c_disk_per_gbs=0.00000007,
)

# --- Per active household per month ------------------------------------------------------------------------------------
U = dict(
    uploads=2.0,               # ASSUMED (plan §18): a monthly CAS plus an occasional broker file
    nightly_builds=15.0,       # ASSUMED (plan §18): ~50% of days, the nightly prebuild for households active in 7 days
    api_requests=250.0,        # ASSUMED: 8 dashboard visits x ~25 API calls, plus ~20 status polls per upload
    emails=1.0,                # ASSUMED: one sign-in email a month (sessions last 30 days, rolling; Google sends none)
    # MEASURED on staging (M16 windows): poll 8.5 D1 rows read and 5.7 ms CPU per request; nightly build
    # ~4,000 market rows + ~80 app rows read, ~5.4 rows written, 24 ms Worker CPU, ~5 queue ops, ~1.8 R2 class A and
    # ~8.3 class B per build. Dashboard calls are taken at 30 rows read (3.5x a poll) to stay on the safe side.
    rows_read_per_req=30.0, cpu_ms_per_req=6.0,
    rows_read_per_build=4080.0, rows_written_per_build=5.4, cpu_ms_per_build=24.0, q_ops_per_build=5.0,
    r2_a_per_build=1.8, r2_b_per_build=8.3,
    # ASSUMED per upload: pdf.js pre-check ~150 ms CPU (plan §3.5), 100 rows written, 3 R2 class A, 5 DO requests.
    cpu_ms_per_upload=150.0, rows_written_per_upload=100.0, r2_a_per_upload=3.0, do_req_per_upload=5.0,
    do_req_per_build=3.0,
    log_events_per_invocation=2.0,  # ASSUMED: the invocation log plus about one console line (observability at 100%)
    d1_kb=50.0, r2_kb=100.0,   # ASSUMED storage per household (staging measured ~6 KB D1 and ~19 KB R2 on synthetic data)
)

# Containers (§3.6): EngineFast = standard-2 (1 vCPU, 6 GiB, 12 GB), EngineBatch = basic (1/4 vCPU, 1 GiB, 4 GB),
# both sleep 60 s after the last request. Uploads arrive over 16 waking hours a day.
FAST = dict(mem=6, disk=12, cpu_s=1.5)     # cpu_s: ASSUMED vCPU-s per real parse (§3.3: ~0.8-1.5)
BATCH = dict(mem=1, disk=4, cpu_s=0.5)     # build ~0.5 vCPU-s (§3.3)
IDLE_S, ACTIVE_H = 61, 16
NIGHTLY_USD_PER_BUILD = 0.08 / 5000        # MEASURED: 5,000-household nightly prebuild cost $0.08 (§3.5)

# Fixed costs (do not grow with users): market-data jobs measured on quiet staging days at ~1M D1 rows read and
# 35-165k written a day; both stay inside the included amounts. Domain renewal is a placeholder (owner's invoice).
DOMAIN_USD_YEAR = 1000 / USD_INR


def over(used, incl, per_unit):
    return max(0.0, used - incl) * per_unit


def awake_seconds(uploads_month):
    """Instance-seconds awake per month for one pool, uniform arrivals over the waking hours."""
    window = ACTIVE_H * 3600 * 30
    lam = uploads_month / window
    # The first slot is awake whenever an upload happened in the last IDLE_S seconds; extra slots open only when
    # requests overlap, which at these rates adds about lam * service time.
    first = window * (1 - math.exp(-lam * IDLE_S))
    extra = uploads_month * 2.0 * (1 - math.exp(-lam * 2.0))
    return first + extra


def containers(n):
    up = n * U["uploads"]
    s_fast, s_batch = awake_seconds(up), awake_seconds(up)
    mem_gibs = s_fast * FAST["mem"] + s_batch * BATCH["mem"]
    disk_gbs = s_fast * FAST["disk"] + s_batch * BATCH["disk"]
    cpu = up * (FAST["cpu_s"] + BATCH["cpu_s"])
    upload_cost = (over(mem_gibs, P["c_mem_incl_gibh"] * 3600, P["c_mem_per_gibs"])
                   + over(disk_gbs, P["c_disk_incl_gbh"] * 3600, P["c_disk_per_gbs"])
                   + over(cpu, P["c_cpu_incl_vcpus"], P["c_cpu_per_vcpus"]))
    nightly = n * U["nightly_builds"] * NIGHTLY_USD_PER_BUILD
    return upload_cost, nightly, (s_fast / 3600) / 30


def month(n):
    builds = n * (U["nightly_builds"] + U["uploads"])
    up = n * U["uploads"]
    req = n * U["api_requests"]
    invocations = req + builds * 2 + up  # queue consumer calls
    lines = {}
    lines["Workers Paid base"] = P["workers_base"]
    lines["Worker requests"] = over(invocations, P["req_incl"], P["req_per_m"] / 1e6)
    cpu = req * U["cpu_ms_per_req"] + builds * U["cpu_ms_per_build"] + up * U["cpu_ms_per_upload"]
    lines["Worker CPU"] = over(cpu, P["cpu_incl_ms"], P["cpu_per_m_ms"] / 1e6)
    lines["Workers Logs"] = over(invocations * U["log_events_per_invocation"], P["logs_incl"], P["logs_per_m"] / 1e6)
    reads = req * U["rows_read_per_req"] + builds * U["rows_read_per_build"] + 30e6  # + market jobs
    writes = builds * U["rows_written_per_build"] + up * U["rows_written_per_upload"] + req * 0.2 + 3e6
    d1_gb = n * U["d1_kb"] / 1e6 + 0.15
    lines["D1 (reads, writes, storage)"] = (over(reads, P["d1_read_incl"], P["d1_read_per_m"] / 1e6)
                                         + over(writes, P["d1_write_incl"], P["d1_write_per_m"] / 1e6)
                                         + over(d1_gb, P["d1_store_incl_gb"], P["d1_store_per_gb"]))
    r2_gb = n * U["r2_kb"] / 1e6 + 0.5
    lines["R2"] = (over(r2_gb, P["r2_store_incl_gb"], P["r2_store_per_gb"])
                   + over(builds * U["r2_a_per_build"] + up * U["r2_a_per_upload"], P["r2_a_incl"], P["r2_a_per_m"] / 1e6)
                   + over(builds * U["r2_b_per_build"] + req * 0.5, P["r2_b_incl"], P["r2_b_per_m"] / 1e6))
    q = builds * U["q_ops_per_build"] + n * U["emails"] * 3 + up * 0.3 * 3
    lines["Queues"] = over(q, P["q_incl"], P["q_per_m"] / 1e6)
    lines["Durable Objects"] = over(up * U["do_req_per_upload"] + builds * U["do_req_per_build"], P["do_req_incl"], P["do_req_per_m"] / 1e6)
    lines["Email Service"] = over(n * U["emails"], P["email_incl"], P["email_per_k"] / 1e3)
    c_up, c_night, fast_h_day = containers(n)
    lines["Containers: uploads and their builds"] = c_up
    lines["Containers: nightly prebuild"] = c_night
    lines["Domain (pocketfolio.in)"] = DOMAIN_USD_YEAR / 12
    lines["BharatStock, Turnstile, Google sign-in, mfapi, AMC sites"] = 0.0
    return lines, fast_h_day


def ai_cost(price_in, price_out, tok_in, tok_out):
    return tok_in * price_in / 1e6 + tok_out * price_out / 1e6


if __name__ == "__main__":
    for n in (1_000, 10_000, 100_000):
        lines, fh = month(n)
        total = sum(lines.values())
        print(f"\n== {n:,} active households (EngineFast slot 0 awake ~{fh:.1f} h/day)")
        for k, v in lines.items():
            print(f"  {k:52} ${v:9.2f}/mo")
        print(f"  {'TOTAL':52} ${total:9.2f}/mo  = ${total * 12:,.0f}/yr")
        per = total * 12 / n
        print(f"  per household per year: ${per:.4f} = Rs {per * USD_INR:.2f}")
    print("\n== AI analysis, cost per analysis (USD), measured tokens on synthetic portfolios A and B")
    measured = {  # Workers AI, 2026-12-03, prompt/completion tokens incl. reasoning
        "GLM-5.3 (Workers AI)": (1.40, 4.40, [(1147, 8099), (2170, 5641)]),
        "DeepSeek V4.1 Flash (Workers AI)": (0.30, 1.20, [(1227, 3913), (2316, 2434)]),
        "GPT-OSS-120B (Workers AI)": (0.35, 0.75, [(1189, 2766), (2202, 2075)]),
        "Gemma 4 26B (Workers AI)": (0.10, 0.30, [(1288, 1939), (2444, 2350)]),
        "Llama 4 Scout (Workers AI)": (0.27, 0.85, [(1124, 802), (2122, 679)]),
        "Mistral Small 3.1 (Workers AI)": (0.351, 0.555, [(1307, 733), (2515, 677)]),
    }
    for k, (pi, po, runs) in measured.items():
        c = [ai_cost(pi, po, a, b) for a, b in runs]
        print(f"  {k:36} A ${c[0]:.4f}  B ${c[1]:.4f}")
    # Claude: ESTIMATED (no key, owner 2026-12-03). Input = the larger Workers AI prompt x 1.3 (newer Claude tokenizer,
    # pricing page) -> ~1,600 (A) / ~3,100 (B). Output = a ~700-word answer (~1,300 tokens) plus 0-3,000 thinking tokens.
    for k, (pi, po) in {"Claude Haiku 5.5": (0.10, 0.50), "Claude Sonnet 5.5": (2.0, 10.0), "Claude Opus 5.5": (4.0, 20.0)}.items():
        lo, hi = ai_cost(pi, po, 1600, 1300), ai_cost(pi, po, 3100, 4300)
        print(f"  {k:36} ${lo:.4f} - ${hi:.4f}")
