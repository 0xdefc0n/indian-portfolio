// Load tests on staging (M16, plan §16 "Load", §3.5). Synthetic users (@sink.pocketfolio.test) and synthetic
// statements only (scripts/loadtest/cdsl-fixture.ts: fake PAN and holder, public fund ISINs). Never real data.
//
//   node scripts/load-test.ts <staging base URL> <phase> [options]
//
// Phases, in order:
//   signup  --users N [--from K]      sign in synthetic users lt-<K..K+N-1>, accept the notice; cookies go to --state
//   burst   --users N [--seconds 120]  each of the first N users uploads its statement, spread evenly over the window;
//                                      follows every queued upload (GET /api/jobs/:id, honouring Retry-After) to the end
//   upload  --users N [--from K]       the same uploads with no timing (seeds households for the nightly test)
//   nightly [--spread 1800]            runs the prebuild now and watches every synthetic household rebuild
//   poll    --users N [--seconds 120]  N clients poll /api/portfolio/status every 2 s (a stress test, harsher than the app)
//   poll-spa --users N                 every dashboard due at once; N clients poll exactly as the app does (§16)
//   cleanup                            deletes every synthetic account (and everything in it)
//
// Options: --state <file> (default: the scratchpad-free ./.loadtest-state.local.json, git-ignored by *.local.*),
//          --concurrency C (sign-ins and seeding; default 50).
// Needs STAGING_EMAIL_SINK_KEY in .dev.vars. Every request carries it: on staging it lifts the per-IP limits, since
// every synthetic user comes from this one machine. The per-user limits still apply.
// Privacy (§0.1): prints counts, status codes, error codes and timings. The data is synthetic anyway.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { devVar } from '../test/helpers/private-pdfs.ts'
import { makeCdslStatement } from './loadtest/cdsl-fixture.ts'

const argv = process.argv.slice(2)
const positional = argv.filter((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'))
const opt = (name: string, dflt: number) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 ? Number(argv[i + 1]) : dflt
}
const optStr = (name: string, dflt: string) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 ? argv[i + 1]! : dflt
}
const base = (positional[0] ?? '').replace(/\/$/, '')
const phase = positional[1] ?? ''
if (!/^https:\/\/[^/]*staging[^/]*$/.test(base)) throw new Error('staging only: pass the staging base URL')
const sinkKey = devVar('STAGING_EMAIL_SINK_KEY')
if (!sinkKey) throw new Error('STAGING_EMAIL_SINK_KEY missing from .dev.vars')
const statePath = optStr('state', '.loadtest-state.local.json')
const CONCURRENCY = opt('concurrency', 50)

// ─── HTTP ────────────────────────────────────────────────────────────────────────────────────────────────────────

type Jar = Record<string, string>
type Res = { status: number; headers: Headers; body: Record<string, unknown> | null; ms: number }
const stats = { requests: 0, byStatus: new Map<number, number>(), errors: new Map<string, number>(), netErrors: 0 }
const bump = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1)

/** `quiet`: the test's own bookkeeping (stats sampling), left out of the request counts. */
async function api(path: string, init: { method?: string; body?: unknown; form?: FormData; jar?: Jar; quiet?: boolean } = {}): Promise<Res> {
  const headers: Record<string, string> = { origin: base, 'x-email-sink-key': sinkKey! }
  if (init.jar && Object.keys(init.jar).length) headers.cookie = Object.entries(init.jar).map(([k, v]) => `${k}=${v}`).join('; ')
  let body: BodyInit | undefined
  if (init.form) body = init.form
  else if (init.body !== undefined) {
    headers['content-type'] = 'application/json'
    body = JSON.stringify(init.body)
  }
  const t0 = performance.now()
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(base + path, { method: init.method ?? (body ? 'POST' : 'GET'), headers, body, redirect: 'manual', signal: AbortSignal.timeout(90_000) })
      if (!init.quiet) {
        stats.requests++
        bump(stats.byStatus, r.status)
      }
      if (init.jar) {
        for (const line of r.headers.getSetCookie()) {
          const [pair] = line.split(';')
          const i = pair!.indexOf('=')
          const v = pair!.slice(i + 1)
          if (/max-age=0/i.test(line) || !v) delete init.jar[pair!.slice(0, i)]
          else init.jar[pair!.slice(0, i)] = v
        }
      }
      const json = (await r.json().catch(() => null)) as Record<string, unknown> | null
      if (!init.quiet && r.status >= 400 && typeof json?.code === 'string') bump(stats.errors, `${r.status} ${json.code}`)
      return { status: r.status, headers: r.headers, body: json, ms: performance.now() - t0 }
    } catch (err) {
      stats.netErrors++
      if (attempt >= 3) throw err
      await sleep(1000 * attempt)
    }
  }
}

const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

/** Run `fn` over `items` with at most `limit` in flight. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i]!, i)
      }
    }),
  )
  return out
}

const pct = (xs: number[], p: number) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]!
}
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`
function printStats(label: string) {
  console.log(`${label}: ${stats.requests} requests; status ${JSON.stringify(Object.fromEntries([...stats.byStatus].sort()))}`)
  if (stats.errors.size) console.log(`  error codes ${JSON.stringify(Object.fromEntries(stats.errors))}`)
  if (stats.netErrors) console.log(`  network errors (retried) ${stats.netErrors}`)
}

// ─── Synthetic users ─────────────────────────────────────────────────────────────────────────────────────────────

type User = { n: number; email: string; pan: string; jar: Jar }
type State = { users: Record<string, User> }
const loadState = (): State => (existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : { users: {} })
const saveState = (s: State) => writeFileSync(statePath, JSON.stringify(s), { mode: 0o600 })

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
/** A synthetic individual PAN for user n: Z, Z, a letter, P (4th letter P = person), a letter, 4 digits, a letter. */
export function fakePan(n: number): string {
  const l = (i: number) => LETTERS[i % LETTERS.length]!
  return `ZZ${l(Math.floor(n / 10_000))}P${l(Math.floor(n / 240_000))}${String(n % 10_000).padStart(4, '0')}${l(n * 7)}`
}
const emailFor = (n: number) => `lt-${n}@sink.pocketfolio.test`

async function signIn(n: number): Promise<User | null> {
  const email = emailFor(n)
  const jar: Jar = {}
  const r = await api('/api/login/email', { body: { email } })
  if (r.status !== 200) return null
  let otp = ''
  for (let i = 0; i < 60 && !otp; i++) {
    await sleep(i < 5 ? 500 : 1000)
    const s = await api(`/api/test/email-sink?to=${encodeURIComponent(email)}`)
    if (s.status === 200) otp = String(s.body?.otp ?? '')
  }
  if (!otp) return null
  if ((await api('/api/auth/sign-in/email-otp', { body: { email, otp }, jar })).status !== 200) return null
  const me = await api('/api/me', { jar })
  if (!me.body?.consent_ok) {
    const c = await api('/api/consent', { body: { notice_version: me.body?.notice_version, adult: true }, jar })
    if (c.status !== 200) return null
  }
  return { n, email, pan: fakePan(n), jar }
}

// ─── Phases ──────────────────────────────────────────────────────────────────────────────────────────────────────

async function signup() {
  const users = opt('users', 10)
  const from = opt('from', 0)
  const state = loadState()
  const todo = Array.from({ length: users }, (_, i) => from + i).filter((n) => !state.users[n])
  const t0 = Date.now()
  let failed = 0
  await pool(todo, CONCURRENCY, async (n, i) => {
    const u = await signIn(n)
    if (u) state.users[n] = u
    else failed++
    if ((i + 1) % 250 === 0) {
      saveState(state)
      console.log(`  ${i + 1}/${todo.length} signed in (${secs(Date.now() - t0)})`)
    }
  })
  saveState(state)
  console.log(`signup: ${todo.length - failed}/${todo.length} new users ok, ${failed} failed, ${Object.keys(state.users).length} in state, ${secs(Date.now() - t0)}`)
  printStats('signup')
}

type UploadOutcome = { n: number; status: number; code: string | null; path: 'direct' | 'queued' | 'refused'; end: string; startedAt: number; doneAt: number; polls: number; etaS?: number; shown?: { at: number; eta: number } }

/** Upload user n's statement; follow a queued job to its end. */
async function uploadOne(u: User): Promise<UploadOutcome> {
  const pdf = makeCdslStatement({ pan: u.pan, holder: `LOAD TEST ${u.n}`, seed: u.n })
  const form = new FormData()
  form.append('file', new Blob([pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), 'statement.pdf')
  form.append('password', u.pan)
  const startedAt = Date.now()
  const r = await api('/api/statements', { form, jar: u.jar })
  const code = typeof r.body?.code === 'string' ? r.body.code : null
  if (r.status === 200 || r.status === 201) return { n: u.n, status: r.status, code, path: 'direct', end: 'done', startedAt, doneAt: Date.now(), polls: 0 }
  if (r.status !== 202) return { n: u.n, status: r.status, code, path: 'refused', end: code ?? String(r.status), startedAt, doneAt: Date.now(), polls: 0 }
  const id = (r.body?.job as { id?: string } | undefined)?.id
  const etaS = Number((r.body?.job as { eta_s?: number } | undefined)?.eta_s ?? Number.NaN) // the ETA shown on queueing (§16: ±50%)
  let polls = 0
  let shown: { at: number; eta: number } | undefined
  for (const deadline = Date.now() + 30 * 60_000; Date.now() < deadline; ) {
    const j = await api(`/api/jobs/${id}`, { jar: u.jar })
    polls++
    const job = j.body?.job as { status?: string; error_code?: string | null; eta_s?: number; eta_measured?: boolean } | undefined
    // The first time the app would show (M16: only once measured), against what was really left.
    if (!shown && job?.status === 'queued' && job.eta_measured && job.eta_s) shown = { at: Date.now(), eta: job.eta_s }
    if (job?.status === 'done' || job?.status === 'failed' || job?.status === 'expired') {
      return { n: u.n, status: 202, code, path: 'queued', end: job.status === 'done' ? 'done' : `${job.status}:${job.error_code ?? ''}`, startedAt, doneAt: Date.now(), polls, etaS, shown }
    }
    const after = Number(j.headers.get('retry-after') ?? 5)
    await sleep(Math.max(1, Math.min(30, after)) * 1000)
  }
  return { n: u.n, status: 202, code, path: 'queued', end: 'timeout', startedAt, doneAt: Date.now(), polls }
}

/** Sample the pool and job counts every few seconds until stop() is called. */
function sampler(everyMs: number, since = 0) {
  const peaks = { fastBusy: 0, fastWarm: 0, fastWaiting: 0, batchBusy: 0, batchWarm: 0, batchWaiting: 0, parked: 0 }
  let last: Record<string, unknown> | null = null
  const ctl = { running: true }
  const loop = (async () => {
    while (ctl.running) {
      const s = await api(`/api/test/load/stats?since=${since}`, { quiet: true }).catch(() => null)
      if (s?.status === 200 && s.body) {
        last = s.body
        const p = s.body.pool as { fast: Record<string, number>; batch: Record<string, number>; parked: { objects: number } }
        peaks.fastBusy = Math.max(peaks.fastBusy, p.fast.busy ?? 0)
        peaks.fastWarm = Math.max(peaks.fastWarm, p.fast.warm ?? 0)
        peaks.fastWaiting = Math.max(peaks.fastWaiting, p.fast.waiting ?? 0)
        peaks.batchBusy = Math.max(peaks.batchBusy, p.batch.busy ?? 0)
        peaks.batchWarm = Math.max(peaks.batchWarm, p.batch.warm ?? 0)
        peaks.batchWaiting = Math.max(peaks.batchWaiting, p.batch.waiting ?? 0)
        peaks.parked = Math.max(peaks.parked, p.parked.objects ?? 0)
      }
      await sleep(everyMs)
    }
  })()
  return {
    peaks,
    last: () => last,
    stop: async () => {
      ctl.running = false
      await loop
    },
  }
}

async function burst(timed: boolean) {
  const n = opt('users', 10)
  const from = opt('from', 0)
  const window = opt('seconds', 120) * 1000
  const state = loadState()
  const users = Array.from({ length: n }, (_, i) => state.users[from + i]).filter((u): u is User => !!u)
  if (users.length < n) console.log(`only ${users.length} of ${n} users are signed in; run signup first`)
  const s = sampler(3000)
  const t0 = Date.now()
  const outcomes = timed
    ? await Promise.all(users.map(async (u, i) => (await sleep((i / users.length) * window), uploadOne(u))))
    : await pool(users, CONCURRENCY, uploadOne)
  const tEnd = Date.now()
  await sleep(4000)
  await s.stop()
  const ends = new Map<string, number>()
  for (const o of outcomes) bump(ends, `${o.path}:${o.end}`)
  const done = outcomes.filter((o) => o.end === 'done')
  const lat = done.map((o) => o.doneAt - o.startedAt)
  const queued = outcomes.filter((o) => o.path === 'queued')
  console.log(`${timed ? 'burst' : 'upload'}: ${users.length} uploads${timed ? ` spread over ${secs(window)}` : ''}; drained in ${secs(tEnd - t0)} from the first upload`)
  console.log(`  outcomes ${JSON.stringify(Object.fromEntries(ends))}`)
  console.log(`  upload → done: p50 ${secs(pct(lat, 50))}, p95 ${secs(pct(lat, 95))}, max ${secs(Math.max(0, ...lat))}`)
  if (queued.length) {
    const ql = queued.map((o) => o.doneAt - o.startedAt)
    console.log(`  queued ${queued.length}: p50 ${secs(pct(ql, 50))}, max ${secs(Math.max(...ql))}, polls per job p50 ${pct(queued.map((o) => o.polls), 50)}`)
    // ETA accuracy: actual wait ÷ the ETA given on queueing. Within ±50% means a ratio of 0.5–1.5.
    const ratios = queued.filter((o) => o.end === 'done' && o.etaS && o.etaS > 0).map((o) => (o.doneAt - o.startedAt) / 1000 / o.etaS!)
    if (ratios.length) {
      const within = ratios.filter((x) => x >= 0.5 && x <= 1.5).length
      console.log(`  ETA on queueing (actual ÷ eta_s, not shown unless measured): p10 ${pct(ratios, 10).toFixed(2)}, p50 ${pct(ratios, 50).toFixed(2)}, p90 ${pct(ratios, 90).toFixed(2)}; within ±50%: ${within}/${ratios.length}`)
    }
    // What users see: the first measured ETA, against the time that was really left then.
    const seen = queued.filter((o) => o.end === 'done' && o.shown).map((o) => (o.doneAt - o.shown!.at) / 1000 / o.shown!.eta)
    const within = seen.filter((x) => x >= 0.5 && x <= 1.5).length
    console.log(`  ETA shown (first measured, actual left ÷ shown): ${seen.length}/${queued.length} jobs saw a time; p10 ${pct(seen, 10).toFixed(2)}, p50 ${pct(seen, 50).toFixed(2)}, p90 ${pct(seen, 90).toFixed(2)}; within ±50%: ${within}/${seen.length}`)
  }
  console.log(`  peaks ${JSON.stringify(s.peaks)}`)
  const last = s.last() as { jobs?: Record<string, number>; parked?: number } | null
  console.log(`  after: jobs ${JSON.stringify(last?.jobs ?? {})}, parked PDFs (tmp/) ${last?.parked ?? '?'}`)
  printStats(timed ? 'burst' : 'upload')
  const fivexx = [...stats.byStatus].filter(([st]) => st >= 500).reduce((a, [, c]) => a + c, 0)
  console.log(`${fivexx === 0 && done.length === users.length && (last?.parked ?? 1) === 0 ? 'ok  ' : 'FAIL'} every upload done, no 5xx, tmp/ empty`)
}

async function nightly() {
  const spread = opt('spread', 1800)
  // stale: as on a real night (a new market day), every synthetic household's inputs have changed.
  const r = await api('/api/test/load/prebuild', { body: { spread_s: spread, stale: true } })
  if (r.status !== 200) throw new Error(`prebuild ${r.status}`)
  const at = Number(r.body?.at)
  const households = Number(r.body?.households ?? 0)
  console.log(`nightly: prebuild enqueued ${households} households (all active ones on staging), spread ${spread} s`)
  const s = sampler(10_000, at)
  const deadline = Date.now() + (spread + 1800) * 1000
  let snaps: Record<string, number> = {}
  while (Date.now() < deadline) {
    await sleep(15_000)
    snaps = ((s.last() as { snapshots?: Record<string, number> } | null)?.snapshots ?? {}) as Record<string, number>
    console.log(`  ${secs(Date.now() - at)}: built ${snaps.built_since ?? 0}/${snaps.total ?? '?'} synthetic, building ${snaps.building ?? 0}, failed ${snaps.failed ?? 0}`)
    if ((snaps.built_since ?? 0) + (snaps.failed ?? 0) >= (snaps.total ?? Infinity)) break
  }
  await s.stop()
  const first = Number(snaps.first_built ?? 0)
  const last = Number(snaps.last_built ?? 0)
  console.log(`  synthetic households rebuilt ${snaps.built_since}/${snaps.total}, failed ${snaps.failed ?? 0}; first ${secs(first - at)}, last ${secs(last - at)} after the prebuild`)
  console.log(`  peaks ${JSON.stringify(s.peaks)}`)
  printStats('nightly')
}

async function poll() {
  const n = opt('users', 10)
  const window = opt('seconds', 120) * 1000
  const state = loadState()
  const users = Object.values(state.users).slice(0, n)
  const t0 = Date.now()
  let r429 = 0
  let r5xx = 0
  const lat: number[] = []
  await Promise.all(
    users.map(async (u, i) => {
      await sleep((i / users.length) * 2000) // a 2 s ramp, so the clients aren't in lockstep
      while (Date.now() - t0 < window) {
        const r = await api('/api/portfolio/status', { jar: u.jar })
        lat.push(r.ms)
        if (r.status === 429) r429++
        if (r.status >= 500) r5xx++
        // The SPA's rule (§11): Retry-After while building, else its own 2 s → 10 s backoff; a steady client here.
        const after = Number(r.headers.get('retry-after') ?? 2)
        await sleep(Math.max(1, after) * 1000)
      }
    }),
  )
  const rps = stats.requests / ((Date.now() - t0) / 1000)
  console.log(`poll: ${users.length} clients for ${secs(window)}: ${stats.requests} requests (${rps.toFixed(0)}/s), 429 ${r429}, 5xx ${r5xx}`)
  console.log(`  latency from here: p50 ${pct(lat, 50).toFixed(0)} ms, p95 ${pct(lat, 95).toFixed(0)} ms`)
  printStats('poll')
  console.log(`${r429 === 0 && r5xx === 0 ? 'ok  ' : 'FAIL'} no 429 and no 5xx`)
}

/**
 * §16 "Polling", as the app really polls: every synthetic household's dashboard is made due at once (prebuild with
 * no spread, inputs stale), then each client runs web/src/lib/api.ts waitForPortfolio(): GET /api/portfolio/status,
 * stop when neither building nor pending, else wait max(backoff, Retry-After) capped at 15 s, backoff 2 s × 1.5,
 * give up after 90 s.
 */
async function pollSpa() {
  const n = opt('users', 10)
  const state = loadState()
  const users = Object.values(state.users).slice(0, n)
  const pre = await api('/api/test/load/prebuild', { body: { spread_s: 0, stale: true } })
  if (pre.status !== 200) throw new Error(`prebuild ${pre.status}`)
  console.log(`poll-spa: prebuild made ${pre.body?.households} dashboards due at once; ${users.length} clients wait like the app`)
  const t0 = Date.now()
  let r429 = 0
  let r5xx = 0
  let ready = 0
  const lat: number[] = []
  const readyAfter: number[] = []
  const perClient: number[] = []
  await Promise.all(
    users.map(async (u, i) => {
      await sleep((i / users.length) * 1000) // the dashboards open within a second of each other
      const start = Date.now()
      let wait = 2
      let calls = 0
      while (Date.now() - start < 90_000) {
        const r = await api('/api/portfolio/status', { jar: u.jar })
        calls++
        lat.push(r.ms)
        if (r.status === 429) r429++
        if (r.status >= 500) r5xx++
        if (r.status === 200 && !r.body?.building && !r.body?.pending) {
          ready++
          readyAfter.push(Date.now() - start)
          break
        }
        const after = Number(r.headers.get('retry-after') ?? 0)
        await sleep(1000 * Math.min(15, Math.max(wait, after)))
        wait = Math.min(15, wait * 1.5)
      }
      perClient.push(calls)
    }),
  )
  const took = (Date.now() - t0) / 1000
  console.log(`poll-spa: ${stats.requests} requests in ${took.toFixed(0)} s (${(stats.requests / took).toFixed(0)}/s average), 429 ${r429}, 5xx ${r5xx}`)
  console.log(`  ready ${ready}/${users.length}; ready after p50 ${secs(pct(readyAfter, 50))}, p95 ${secs(pct(readyAfter, 95))}; calls per client p50 ${pct(perClient, 50)}, max ${Math.max(0, ...perClient)}`)
  console.log(`  latency from here: p50 ${pct(lat, 50).toFixed(0)} ms, p95 ${pct(lat, 95).toFixed(0)} ms`)
  printStats('poll-spa')
  console.log(`${r429 === 0 && r5xx === 0 && ready === users.length ? 'ok  ' : 'FAIL'} every client saw its dashboard ready, no 429, no 5xx`)
}

/** Delete every synthetic account: one worker per first character of the user id, each until its slice is empty. */
async function cleanup() {
  let left = Infinity
  let deleted = 0
  const t0 = Date.now()
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'.split('')
  await pool(chars, opt('concurrency', 16), async (prefix) => {
    for (;;) {
      const r = await api('/api/test/load/purge', { body: { limit: 50, prefix } })
      if (r.status !== 200) throw new Error(`purge ${r.status}`)
      deleted += Number(r.body?.deleted ?? 0)
      left = Number(r.body?.left ?? 0)
      if (!Number(r.body?.deleted ?? 0)) break // this slice is empty
    }
  })
  // Anything left over (an id outside the slices): one more pass without a prefix.
  while (left > 0) {
    const r = await api('/api/test/load/purge', { body: { limit: 50 } })
    if (r.status !== 200) throw new Error(`purge ${r.status}`)
    deleted += Number(r.body?.deleted ?? 0)
    left = Number(r.body?.left ?? 0)
    if (!Number(r.body?.deleted ?? 0)) break
  }
  writeFileSync(statePath, JSON.stringify({ users: {} }))
  const s = await api('/api/test/load/stats')
  console.log(`cleanup: ${deleted} synthetic accounts deleted in ${secs(Date.now() - t0)}; left: users ${s.body?.users}, parked ${s.body?.parked}`)
}

const phases: Record<string, () => Promise<void>> = { signup, burst: () => burst(true), upload: () => burst(false), nightly, poll, 'poll-spa': pollSpa, cleanup }
if (!phases[phase]) throw new Error(`phase: one of ${Object.keys(phases).join(', ')}`)
await phases[phase]!()
